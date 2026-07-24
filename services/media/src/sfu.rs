//! The SFU engine: one tokio task owns every `str0m::Rtc` instance and
//! drives them from a single loop, mirroring str0m's own `chat` example
//! (github.com/algesten/str0m/blob/main/examples/chat.rs) adapted to
//! async/tokio and scoped per voice channel instead of one global room.
//!
//! Deliberately simplified versus that reference for an audio-only MVP
//! (ADR 0007): no simulcast/rid selection, no keyframe requests (a video
//! codec concept), and no `ToStop`/`NegotiatingStop` track-removal
//! lifecycle — when a participant leaves, other participants' outgoing
//! m-lines for them simply go idle rather than being renegotiated away.
//! Acceptable for small, short-lived voice rooms; revisit if channels start
//! seeing enough churn for idle m-lines to matter.
//!
//! Signaling (SDP offer/answer, renegotiation) travels over each client's
//! WebSocket connection (`crate::signaling`), not a WebRTC data channel —
//! unlike the str0m example, we already have a persistent per-client
//! channel for exactly this purpose (ADR 0007), so there's no need for the
//! data-channel bootstrapping the reference example uses.

use std::net::SocketAddr;
use std::time::Instant;

use str0m::change::{SdpAnswer, SdpOffer, SdpPendingOffer};
use str0m::media::{Direction, MediaData, MediaKind, Mid};
use str0m::net::{Protocol, Receive};
use str0m::{Candidate, Event, IceConnectionState, Input, Output, Rtc};
use tokio::net::UdpSocket;
use tokio::sync::{mpsc, oneshot};
use uuid::Uuid;

use crate::config::Config;
use crate::webhook::{VoiceStateEvent, notify_state_change};

pub type ConnId = Uuid;

/// Messages the SFU loop sends back out to one client's WS handler.
pub enum ToClient {
    Answer(SdpAnswer),
    /// Server-initiated renegotiation offer — sent whenever this client's
    /// set of outgoing tracks changes (another participant joined).
    RenegotiateOffer(SdpOffer),
}

enum Command {
    Join {
        conn_id: ConnId,
        user_id: Uuid,
        channel_id: Uuid,
        offer: SdpOffer,
        to_client: mpsc::UnboundedSender<ToClient>,
        reply: oneshot::Sender<Result<(), String>>,
    },
    Answer {
        conn_id: ConnId,
        answer: SdpAnswer,
    },
    Leave {
        conn_id: ConnId,
    },
}

/// Cheap to clone — every WS connection holds one, all sending into the
/// same run loop.
#[derive(Clone)]
pub struct SfuHandle {
    tx: mpsc::UnboundedSender<Command>,
}

impl SfuHandle {
    pub async fn join(
        &self,
        conn_id: ConnId,
        user_id: Uuid,
        channel_id: Uuid,
        offer: SdpOffer,
        to_client: mpsc::UnboundedSender<ToClient>,
    ) -> Result<(), String> {
        let (reply, reply_rx) = oneshot::channel();
        self.tx
            .send(Command::Join {
                conn_id,
                user_id,
                channel_id,
                offer,
                to_client,
                reply,
            })
            .map_err(|_| "sfu loop is gone".to_string())?;
        reply_rx
            .await
            .map_err(|_| "sfu loop dropped the reply".to_string())?
    }

    pub fn answer(&self, conn_id: ConnId, answer: SdpAnswer) {
        let _ = self.tx.send(Command::Answer { conn_id, answer });
    }

    pub fn leave(&self, conn_id: ConnId) {
        let _ = self.tx.send(Command::Leave { conn_id });
    }
}

struct TrackIn {
    origin: ConnId,
}

#[derive(Clone, Copy)]
enum TrackOutState {
    ToOpen,
    Negotiating(Mid),
    Open(Mid),
}

struct TrackOut {
    origin: ConnId,
    state: TrackOutState,
}

struct Client {
    conn_id: ConnId,
    user_id: Uuid,
    channel_id: Uuid,
    rtc: Rtc,
    to_client: mpsc::UnboundedSender<ToClient>,
    pending: Option<SdpPendingOffer>,
    tracks_in: Vec<TrackIn>,
    tracks_out: Vec<TrackOut>,
    reported_connected: bool,
}

/// One event a client's `poll_output` loop produced that needs fanning out
/// to the rest of its channel.
enum Propagated {
    TrackOpen {
        channel_id: Uuid,
        origin: ConnId,
    },
    MediaData {
        channel_id: Uuid,
        origin: ConnId,
        data: Box<MediaData>,
    },
    /// This client just finished ICE+DTLS for the first time.
    Connected {
        user_id: Uuid,
        channel_id: Uuid,
    },
}

pub fn spawn(config: Config, socket: UdpSocket) -> SfuHandle {
    let (tx, rx) = mpsc::unbounded_channel();
    tokio::spawn(run(config, socket, rx));
    SfuHandle { tx }
}

async fn run(config: Config, socket: UdpSocket, mut commands: mpsc::UnboundedReceiver<Command>) {
    let mut clients: Vec<Client> = Vec::new();
    let mut buf = vec![0u8; 2000];

    loop {
        reap_dead_clients(&config, &mut clients);

        let propagated = poll_all_clients(&mut clients, &socket).await;
        for p in propagated {
            propagate(&config, &mut clients, p);
        }

        let next_wake = tokio::time::Instant::from_std(
            Instant::now() + tokio::time::Duration::from_millis(100),
        );

        tokio::select! {
            cmd = commands.recv() => {
                if let Some(cmd) = cmd {
                    handle_command(&config, &mut clients, cmd, &socket).await;
                }
            }
            result = socket.recv_from(&mut buf) => {
                if let Ok((n, source)) = result {
                    handle_udp_datagram(&mut clients, &socket, &buf[..n], source);
                }
            }
            _ = tokio::time::sleep_until(next_wake) => {}
        }

        let now = Instant::now();
        for client in &mut clients {
            let _ = client.rtc.handle_input(Input::Timeout(now));
        }
    }
}

fn reap_dead_clients(config: &Config, clients: &mut Vec<Client>) {
    let mut i = 0;
    while i < clients.len() {
        if clients[i].rtc.is_alive() {
            i += 1;
            continue;
        }
        let dead = clients.remove(i);
        if dead.reported_connected {
            let config = config.clone();
            tokio::spawn(async move {
                notify_state_change(
                    &config,
                    VoiceStateEvent::Left,
                    dead.user_id,
                    dead.channel_id,
                )
                .await;
            });
        }
    }
}

/// Polls every alive client until each reports a timeout, transmitting UDP
/// output as it comes and collecting events to propagate afterward.
async fn poll_all_clients(clients: &mut [Client], socket: &UdpSocket) -> Vec<Propagated> {
    let mut propagated = Vec::new();

    for client in clients.iter_mut() {
        loop {
            if !client.rtc.is_alive() {
                break;
            }
            if negotiate_if_needed(
                &mut client.rtc,
                &mut client.tracks_out,
                &mut client.pending,
                &client.to_client,
            ) {
                continue;
            }
            match client.rtc.poll_output() {
                Ok(Output::Timeout(_)) => break,
                Ok(Output::Transmit(transmit)) => {
                    let _ = socket
                        .send_to(&transmit.contents, transmit.destination)
                        .await;
                }
                Ok(Output::Event(event)) => {
                    if let Some(p) = handle_event(client, event) {
                        propagated.push(p);
                    }
                }
                Err(e) => {
                    tracing::warn!("client {} poll_output failed: {e:?}", client.conn_id);
                    client.rtc.disconnect();
                    break;
                }
            }
        }
    }

    propagated
}

fn handle_event(client: &mut Client, event: Event) -> Option<Propagated> {
    match event {
        Event::Connected => {
            if client.reported_connected {
                return None;
            }
            client.reported_connected = true;
            Some(Propagated::Connected {
                user_id: client.user_id,
                channel_id: client.channel_id,
            })
        }
        Event::IceConnectionStateChange(IceConnectionState::Disconnected) => {
            client.rtc.disconnect();
            None
        }
        Event::MediaAdded(_media_added) => {
            client.tracks_in.push(TrackIn {
                origin: client.conn_id,
            });
            Some(Propagated::TrackOpen {
                channel_id: client.channel_id,
                origin: client.conn_id,
            })
        }
        Event::MediaData(data) => Some(Propagated::MediaData {
            channel_id: client.channel_id,
            origin: client.conn_id,
            data: Box::new(data),
        }),
        _ => None,
    }
}

fn negotiate_if_needed(
    rtc: &mut Rtc,
    tracks_out: &mut [TrackOut],
    pending: &mut Option<SdpPendingOffer>,
    to_client: &mpsc::UnboundedSender<ToClient>,
) -> bool {
    if pending.is_some() {
        return false;
    }

    let mut change = rtc.sdp_api();
    let mut added_any = false;
    for track in tracks_out.iter_mut() {
        if let TrackOutState::ToOpen = track.state {
            let stream_id = track.origin.to_string();
            let mid = change.add_media(
                MediaKind::Audio,
                Direction::SendOnly,
                Some(stream_id),
                None,
                None,
            );
            track.state = TrackOutState::Negotiating(mid);
            added_any = true;
        }
    }

    if !added_any {
        return false;
    }

    let Some((offer, new_pending)) = change.apply() else {
        return false;
    };

    *pending = Some(new_pending);
    let _ = to_client.send(ToClient::RenegotiateOffer(offer));
    true
}

/// Fans one client's event out to every other client in the same channel
/// (or, for `Connected`, notifies the presence webhook).
fn propagate(config: &Config, clients: &mut [Client], propagated: Propagated) {
    match propagated {
        Propagated::Connected {
            user_id,
            channel_id,
        } => {
            let config = config.clone();
            tokio::spawn(async move {
                notify_state_change(&config, VoiceStateEvent::Joined, user_id, channel_id).await;
            });
        }
        Propagated::TrackOpen { channel_id, origin } => {
            for client in clients.iter_mut() {
                if client.channel_id == channel_id && client.conn_id != origin {
                    client.tracks_out.push(TrackOut {
                        origin,
                        state: TrackOutState::ToOpen,
                    });
                }
            }
        }
        Propagated::MediaData {
            channel_id,
            origin,
            data,
        } => {
            for client in clients.iter_mut() {
                if client.channel_id != channel_id || client.conn_id == origin {
                    continue;
                }
                write_media_out(client, origin, &data);
            }
        }
    }
}

fn write_media_out(client: &mut Client, origin: ConnId, data: &MediaData) {
    let Some(mid) = client
        .tracks_out
        .iter()
        .find(|t| t.origin == origin)
        .and_then(|t| match t.state {
            TrackOutState::Open(m) => Some(m),
            _ => None,
        })
    else {
        return;
    };

    let Some(writer) = client.rtc.writer(mid) else {
        return;
    };
    let Some(pt) = writer.match_params(data.params) else {
        return;
    };
    if let Err(e) = writer.write(pt, data.network_time, data.time, data.data.clone()) {
        tracing::warn!("client {} write failed: {e:?}", client.conn_id);
        client.rtc.disconnect();
    }
}

fn handle_udp_datagram(
    clients: &mut [Client],
    socket: &UdpSocket,
    data: &[u8],
    source: SocketAddr,
) {
    let Ok(contents) = data.try_into() else {
        return;
    };
    let Ok(destination) = socket.local_addr() else {
        return;
    };
    let input = Input::Receive(
        Instant::now(),
        Receive {
            proto: Protocol::Udp,
            source,
            destination,
            contents,
        },
    );
    if let Some(client) = clients.iter_mut().find(|c| c.rtc.accepts(&input)) {
        let _ = client.rtc.handle_input(input);
    }
}

async fn handle_command(
    config: &Config,
    clients: &mut Vec<Client>,
    cmd: Command,
    socket: &UdpSocket,
) {
    match cmd {
        Command::Join {
            conn_id,
            user_id,
            channel_id,
            offer,
            to_client,
            reply,
        } => {
            let result = join(
                config, clients, socket, conn_id, user_id, channel_id, offer, to_client,
            )
            .await;
            let _ = reply.send(result);
        }
        Command::Answer { conn_id, answer } => {
            if let Some(client) = clients.iter_mut().find(|c| c.conn_id == conn_id)
                && let Some(pending) = client.pending.take()
            {
                match client.rtc.sdp_api().accept_answer(pending, answer) {
                    Ok(()) => {
                        for t in &mut client.tracks_out {
                            if let TrackOutState::Negotiating(m) = t.state {
                                t.state = TrackOutState::Open(m);
                            }
                        }
                    }
                    Err(e) => {
                        tracing::warn!("client {conn_id} rejected answer: {e:?}");
                        client.rtc.disconnect();
                    }
                }
            }
        }
        Command::Leave { conn_id } => {
            if let Some(client) = clients.iter_mut().find(|c| c.conn_id == conn_id) {
                client.rtc.disconnect();
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
async fn join(
    config: &Config,
    clients: &mut Vec<Client>,
    socket: &UdpSocket,
    conn_id: ConnId,
    user_id: Uuid,
    channel_id: Uuid,
    offer: SdpOffer,
    to_client: mpsc::UnboundedSender<ToClient>,
) -> Result<(), String> {
    let local_addr = socket
        .local_addr()
        .map_err(|e| format!("no local socket address: {e}"))?;

    // Announced with the configured public IP (ADR 0007) rather than
    // discovered — this process's own view of its address is meaningless
    // when it's running in a container.
    let public_addr = SocketAddr::new(config.public_ip, local_addr.port());

    let mut rtc = Rtc::builder().build(Instant::now());
    let candidate =
        Candidate::host(public_addr, "udp").map_err(|e| format!("invalid host candidate: {e}"))?;
    if rtc.add_local_candidate(candidate).is_none() {
        return Err("failed to add local candidate".to_string());
    }

    let answer = rtc
        .sdp_api()
        .accept_offer(offer)
        .map_err(|e| format!("offer rejected: {e}"))?;

    let mut client = Client {
        conn_id,
        user_id,
        channel_id,
        rtc,
        to_client: to_client.clone(),
        pending: None,
        tracks_in: Vec::new(),
        tracks_out: Vec::new(),
        reported_connected: false,
    };

    // Every track already flowing in this channel needs to fan out to the
    // newly joined client too — negotiated on the next poll cycle.
    for other in clients.iter().filter(|c| c.channel_id == channel_id) {
        for track in &other.tracks_in {
            client.tracks_out.push(TrackOut {
                origin: track.origin,
                state: TrackOutState::ToOpen,
            });
        }
    }

    clients.push(client);
    let _ = to_client.send(ToClient::Answer(answer));
    Ok(())
}
