//! Shared JWT issuing/verification: user access tokens (`services/api`) and
//! voice session tokens (`services/api` mints, `services/media` verifies).
//! Lives outside `frend-domain` deliberately — it's tied to a specific
//! technology (`jsonwebtoken`/HS256), whereas `frend-domain` stays pure
//! business rules with no crypto or I/O dependency. Lives outside
//! `services/api` so `services/media` can verify a voice token standalone,
//! with no synchronous callback to the API on every signaling message (see
//! ADR 0007).

use chrono::{Duration, Utc};
use frend_domain::errors::AuthError;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: Uuid,
    pub iat: i64,
    pub exp: i64,
}

pub fn issue_access_token(
    user_id: Uuid,
    secret: &str,
    ttl_seconds: i64,
) -> Result<String, AuthError> {
    let now = Utc::now();
    let claims = Claims {
        sub: user_id,
        iat: now.timestamp(),
        exp: (now + Duration::seconds(ttl_seconds)).timestamp(),
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| AuthError::Storage(e.to_string()))
}

pub fn verify_access_token(token: &str, secret: &str) -> Result<Claims, AuthError> {
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|err| match err.kind() {
        jsonwebtoken::errors::ErrorKind::ExpiredSignature => AuthError::TokenExpired,
        _ => AuthError::InvalidToken,
    })
}

/// Claims for a short-lived voice session token: scopes the bearer to one
/// user joining one voice channel. Deliberately a separate struct from
/// `Claims` rather than reusing `sub` for the channel — the two token kinds
/// mean different things and conflating them was flagged as a risk in ADR
/// 0007.
#[derive(Debug, Serialize, Deserialize)]
pub struct VoiceClaims {
    pub user_id: Uuid,
    pub channel_id: Uuid,
    pub iat: i64,
    pub exp: i64,
}

pub fn issue_voice_token(
    user_id: Uuid,
    channel_id: Uuid,
    secret: &str,
    ttl_seconds: i64,
) -> Result<String, AuthError> {
    let now = Utc::now();
    let claims = VoiceClaims {
        user_id,
        channel_id,
        iat: now.timestamp(),
        exp: (now + Duration::seconds(ttl_seconds)).timestamp(),
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| AuthError::Storage(e.to_string()))
}

pub fn verify_voice_token(token: &str, secret: &str) -> Result<VoiceClaims, AuthError> {
    decode::<VoiceClaims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|err| match err.kind() {
        jsonwebtoken::errors::ErrorKind::ExpiredSignature => AuthError::TokenExpired,
        _ => AuthError::InvalidToken,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_a_valid_access_token() {
        let user_id = Uuid::new_v4();
        let token = issue_access_token(user_id, "test-secret", 900).unwrap();
        let claims = verify_access_token(&token, "test-secret").unwrap();
        assert_eq!(claims.sub, user_id);
    }

    #[test]
    fn rejects_access_token_signed_with_a_different_secret() {
        let token = issue_access_token(Uuid::new_v4(), "secret-a", 900).unwrap();
        let result = verify_access_token(&token, "secret-b");
        assert_eq!(result.unwrap_err(), AuthError::InvalidToken);
    }

    #[test]
    fn rejects_expired_access_token() {
        // jsonwebtoken's default `Validation` allows a 60s leeway, so the
        // expiry needs to be well past that to reliably trip as expired.
        let token = issue_access_token(Uuid::new_v4(), "test-secret", -120).unwrap();
        let result = verify_access_token(&token, "test-secret");
        assert_eq!(result.unwrap_err(), AuthError::TokenExpired);
    }

    #[test]
    fn round_trips_a_valid_voice_token() {
        let user_id = Uuid::new_v4();
        let channel_id = Uuid::new_v4();
        let token = issue_voice_token(user_id, channel_id, "test-secret", 60).unwrap();
        let claims = verify_voice_token(&token, "test-secret").unwrap();
        assert_eq!(claims.user_id, user_id);
        assert_eq!(claims.channel_id, channel_id);
    }

    #[test]
    fn rejects_voice_token_signed_with_a_different_secret() {
        let token = issue_voice_token(Uuid::new_v4(), Uuid::new_v4(), "secret-a", 60).unwrap();
        let result = verify_voice_token(&token, "secret-b");
        assert_eq!(result.unwrap_err(), AuthError::InvalidToken);
    }

    #[test]
    fn rejects_expired_voice_token() {
        let token = issue_voice_token(Uuid::new_v4(), Uuid::new_v4(), "test-secret", -120).unwrap();
        let result = verify_voice_token(&token, "test-secret");
        assert_eq!(result.unwrap_err(), AuthError::TokenExpired);
    }

    #[test]
    fn an_access_token_does_not_verify_as_a_voice_token() {
        // Different claim shapes (no `channel_id` on `Claims`) — decoding an
        // access token as `VoiceClaims` should fail rather than silently
        // succeed with a garbage/default `channel_id`.
        let token = issue_access_token(Uuid::new_v4(), "test-secret", 900).unwrap();
        let result = verify_voice_token(&token, "test-secret");
        assert!(result.is_err());
    }
}
