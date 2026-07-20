use rand::RngCore;
use sha2::{Digest, Sha256};

/// Generates a raw opaque refresh token — 32 bytes of randomness, hex-encoded.
/// The raw value goes to the client; only its hash is ever stored (see ADR 0005).
pub fn generate_raw() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn hash(raw: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(raw.as_bytes());
    hex::encode(hasher.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_is_deterministic() {
        let raw = generate_raw();
        assert_eq!(hash(&raw), hash(&raw));
    }

    #[test]
    fn different_tokens_hash_differently() {
        assert_ne!(hash(&generate_raw()), hash(&generate_raw()));
    }
}
