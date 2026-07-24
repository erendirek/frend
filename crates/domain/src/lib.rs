//! Pure domain layer: entities, DTOs, error types, and port (repository trait)
//! definitions. No I/O — see CLAUDE.md's hexagonal architecture note.

pub mod dto;
pub mod entities;
pub mod errors;
pub mod ports;

pub use dto::*;
pub use entities::*;
pub use errors::*;
pub use ports::*;

#[cfg(test)]
mod tests {
    use super::dto::{
        CreateChannelRequest, CreateGuildRequest, CreateMessageRequest, RegisterRequest,
        SendFriendRequestRequest, StartDmRequest,
    };
    use super::errors::{AuthError, FriendshipError, GuildError};
    use uuid::Uuid;

    fn valid_request() -> RegisterRequest {
        RegisterRequest {
            username: "alice".to_string(),
            email: "alice@example.com".to_string(),
            password: "hunter22".to_string(),
        }
    }

    #[test]
    fn accepts_valid_registration() {
        assert!(valid_request().validate().is_ok());
    }

    #[test]
    fn rejects_short_username() {
        let req = RegisterRequest {
            username: "ab".to_string(),
            ..valid_request()
        };
        assert_eq!(req.validate(), Err(AuthError::InvalidUsername));
    }

    #[test]
    fn rejects_email_without_at_or_dot() {
        let req = RegisterRequest {
            email: "not-an-email".to_string(),
            ..valid_request()
        };
        assert_eq!(req.validate(), Err(AuthError::InvalidEmail));
    }

    #[test]
    fn rejects_short_password() {
        let req = RegisterRequest {
            password: "short".to_string(),
            ..valid_request()
        };
        assert_eq!(req.validate(), Err(AuthError::PasswordTooShort));
    }

    #[test]
    fn accepts_valid_guild_name() {
        let req = CreateGuildRequest {
            name: "My Guild".to_string(),
        };
        assert!(req.validate().is_ok());
    }

    #[test]
    fn rejects_blank_guild_name() {
        let req = CreateGuildRequest {
            name: "   ".to_string(),
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidName));
    }

    #[test]
    fn rejects_overlong_guild_name() {
        let req = CreateGuildRequest {
            name: "a".repeat(101),
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidName));
    }

    #[test]
    fn accepts_valid_channel_name() {
        let req = CreateChannelRequest {
            name: "general".to_string(),
            kind: None,
        };
        assert!(req.validate().is_ok());
    }

    #[test]
    fn rejects_blank_channel_name() {
        let req = CreateChannelRequest {
            name: "".to_string(),
            kind: None,
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidName));
    }

    #[test]
    fn accepts_voice_kind() {
        let req = CreateChannelRequest {
            name: "general".to_string(),
            kind: Some("voice".to_string()),
        };
        assert!(req.validate().is_ok());
        assert!(req.is_voice());
    }

    #[test]
    fn rejects_unknown_kind() {
        let req = CreateChannelRequest {
            name: "general".to_string(),
            kind: Some("dm".to_string()),
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidChannelKind));
    }

    #[test]
    fn accepts_valid_message_content() {
        let req = CreateMessageRequest {
            content: "hello there".to_string(),
        };
        assert!(req.validate().is_ok());
    }

    #[test]
    fn rejects_blank_message_content() {
        let req = CreateMessageRequest {
            content: "   ".to_string(),
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidMessageContent));
    }

    #[test]
    fn rejects_overlong_message_content() {
        let req = CreateMessageRequest {
            content: "a".repeat(4001),
        };
        assert_eq!(req.validate(), Err(GuildError::InvalidMessageContent));
    }

    #[test]
    fn accepts_dm_with_another_user() {
        let requester = Uuid::new_v4();
        let req = StartDmRequest {
            user_id: Uuid::new_v4(),
        };
        assert!(req.validate(requester).is_ok());
    }

    #[test]
    fn rejects_dm_with_self() {
        let requester = Uuid::new_v4();
        let req = StartDmRequest { user_id: requester };
        assert_eq!(req.validate(requester), Err(GuildError::InvalidDmTarget));
    }

    #[test]
    fn accepts_friend_request_to_other_user() {
        let requester = Uuid::new_v4();
        let req = SendFriendRequestRequest {
            user_id: Uuid::new_v4(),
        };
        assert!(req.validate(requester).is_ok());
    }

    #[test]
    fn rejects_friend_request_to_self() {
        let requester = Uuid::new_v4();
        let req = SendFriendRequestRequest { user_id: requester };
        assert_eq!(req.validate(requester), Err(FriendshipError::SelfRequest));
    }
}
