use utoipa::openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme};
use utoipa::{Modify, OpenApi};

#[derive(OpenApi)]
#[openapi(
    paths(
        crate::routes::auth::register,
        crate::routes::auth::login,
        crate::routes::auth::refresh,
        crate::routes::auth::logout,
        crate::routes::auth::me,
        crate::routes::guilds::create_guild,
        crate::routes::guilds::list_guilds,
        crate::routes::guilds::get_guild,
        crate::routes::guilds::update_guild,
        crate::routes::guilds::delete_guild,
        crate::routes::guilds::join_guild,
        crate::routes::guilds::leave_guild,
        crate::routes::guilds::list_members,
        crate::routes::channels::create_channel,
        crate::routes::channels::list_channels,
        crate::routes::channels::update_channel,
        crate::routes::channels::delete_channel,
        crate::routes::messages::create_message,
        crate::routes::messages::list_messages,
        crate::routes::dms::start_dm,
        crate::routes::dms::list_dms,
        crate::routes::users::search_users,
        crate::routes::users::lookup_user,
        crate::routes::friends::send_friend_request,
        crate::routes::friends::list_pending_requests,
        crate::routes::friends::accept_friend_request,
        crate::routes::friends::decline_friend_request,
        crate::routes::friends::list_friends,
        crate::routes::friends::unfriend,
        crate::routes::friends::block_user,
        crate::routes::voice::join_voice,
    ),
    components(schemas(
        frend_domain::dto::RegisterRequest,
        frend_domain::dto::LoginRequest,
        frend_domain::dto::RefreshRequest,
        frend_domain::dto::LogoutRequest,
        frend_domain::dto::AuthTokens,
        frend_domain::dto::UserProfile,
        frend_domain::dto::CreateGuildRequest,
        frend_domain::dto::UpdateGuildRequest,
        frend_domain::dto::GuildResponse,
        frend_domain::dto::CreateChannelRequest,
        frend_domain::dto::UpdateChannelRequest,
        frend_domain::dto::ChannelResponse,
        frend_domain::dto::GuildMemberResponse,
        frend_domain::dto::CreateMessageRequest,
        frend_domain::dto::MessageResponse,
        frend_domain::dto::StartDmRequest,
        frend_domain::dto::DmChannelResponse,
        frend_domain::dto::SendFriendRequestRequest,
        frend_domain::dto::FriendshipResponse,
        frend_domain::dto::JoinVoiceResponse,
    )),
    tags(
        (name = "auth", description = "Registration, login, and session management"),
        (name = "guilds", description = "Guild CRUD and membership"),
        (name = "channels", description = "Channel CRUD under a guild"),
        (name = "messages", description = "Message persistence and history under a channel"),
        (name = "dms", description = "One-to-one direct message channels"),
        (name = "users", description = "User search and lookup"),
        (name = "friends", description = "Friend requests and friendships"),
        (name = "voice", description = "Voice channel join (services/media handshake)"),
    ),
    modifiers(&SecurityAddon)
)]
pub struct ApiDoc;

struct SecurityAddon;

impl Modify for SecurityAddon {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        if let Some(components) = openapi.components.as_mut() {
            components.add_security_scheme(
                "bearer_auth",
                SecurityScheme::Http(
                    HttpBuilder::new()
                        .scheme(HttpAuthScheme::Bearer)
                        .bearer_format("JWT")
                        .build(),
                ),
            );
        }
    }
}
