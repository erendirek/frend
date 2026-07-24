//! Env config, mirroring `services/api/src/state.rs`'s `JwtConfig::from_env()` shape.

use std::net::IpAddr;

#[derive(Clone)]
pub struct Config {
    pub host: IpAddr,
    pub port: u16,
    /// The address ICE candidates are announced with — must be the address
    /// clients can actually reach this process at. In a container this is
    /// never the process's own view of its address (see ADR 0007).
    pub public_ip: IpAddr,
    /// Shared with `services/api` — verifies voice tokens it minted.
    pub jwt_secret: String,
    /// Base URL of `services/api`'s internal endpoint, for the
    /// join/leave presence webhook.
    pub api_internal_url: String,
    /// Shared secret authenticating this service to the internal webhook.
    pub internal_secret: String,
}

impl Config {
    pub fn from_env() -> Self {
        Self {
            host: parse_env("MEDIA_HOST", "0.0.0.0"),
            port: parse_env("MEDIA_PORT", "7880"),
            public_ip: parse_env("MEDIA_PUBLIC_IP", "127.0.0.1"),
            jwt_secret: std::env::var("JWT_SECRET")
                .unwrap_or_else(|_| "dev-only-change-me".to_string()),
            api_internal_url: std::env::var("API_INTERNAL_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string()),
            internal_secret: std::env::var("MEDIA_INTERNAL_SECRET")
                .unwrap_or_else(|_| "dev-only-change-me".to_string()),
        }
    }
}

fn parse_env<T: std::str::FromStr>(key: &str, default: &str) -> T {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or_else(|| default.parse().ok().expect("hardcoded default parses"))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Dedicated key, not a real config var (MEDIA_PORT etc.) — avoids racing
    // other tests that might read those through `Config::from_env()`.
    const TEST_KEY: &str = "FREND_MEDIA_TEST_ONLY_PARSE_ENV_VAR";

    // A single test function, run sequentially, mutating one shared env var —
    // splitting this across multiple #[test] fns would race since cargo runs
    // tests in the same process on multiple threads.
    #[test]
    fn parse_env_default_override_and_unparseable_fallback() {
        unsafe {
            std::env::remove_var(TEST_KEY);
        }
        let value: u16 = parse_env(TEST_KEY, "7880");
        assert_eq!(value, 7880, "should fall back to the default when unset");

        unsafe {
            std::env::set_var(TEST_KEY, "9999");
        }
        let value: u16 = parse_env(TEST_KEY, "7880");
        assert_eq!(value, 9999, "should use the env var when set and parseable");

        unsafe {
            std::env::set_var(TEST_KEY, "not-a-number");
        }
        let value: u16 = parse_env(TEST_KEY, "7880");
        assert_eq!(
            value, 7880,
            "should fall back to the default when unparseable"
        );

        unsafe {
            std::env::remove_var(TEST_KEY);
        }
    }
}
