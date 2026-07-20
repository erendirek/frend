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
    use super::dto::RegisterRequest;
    use super::errors::AuthError;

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
}
