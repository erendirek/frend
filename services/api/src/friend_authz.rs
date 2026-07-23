//! Authorization check shared by the DM-start and (implicitly) friend
//! routes: whether two users are accepted friends. Mirrors
//! `channel_authz.rs`'s pattern of keeping authorization decisions in
//! `services/api` rather than teaching a repository about the friendship
//! domain concept.

use frend_domain::errors::FriendshipError;
use frend_domain::ports::FriendshipRepository;
use uuid::Uuid;

use crate::state::AppState;

pub async fn require_friendship(state: &AppState, a: Uuid, b: Uuid) -> Result<(), FriendshipError> {
    match state.friendship_repo.find_between(a, b).await? {
        Some(friendship) if friendship.is_accepted() => Ok(()),
        _ => Err(FriendshipError::NotFriends),
    }
}
