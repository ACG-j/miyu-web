//! 网页界面自己的版本（miyu-agent/miyu#108）：`miyu-web --version`（`-V`）照核心 `miyu --version` 的样子印 `miyu-web <版本>`；
//! `GET /listen` 带上正在跑的这一份的版本（`version`），设置页「通用」最底下照它写「网页界面 <版本>」，不从核心的软件包列表里查。

use std::process::Command;

use serde_json::Value;

use crate::support::*;

/// 编这个程序时的版本（工作区的版本，和 `webui/package.toml` 一样）。
const VERSION: &str = env!("CARGO_PKG_VERSION");

#[test]
fn version_flag_prints_the_program_name_and_its_version() {
    for flag in ["--version", "-V"] {
        let out = Command::new(env!("CARGO_BIN_EXE_miyu-web"))
            .arg(flag)
            .output()
            .expect("跑得起来");
        assert!(out.status.success(), "{flag}：{out:?}");
        assert_eq!(
            String::from_utf8_lossy(&out.stdout),
            format!("miyu-web {VERSION}\n"),
            "{flag}"
        );
        assert!(out.stderr.is_empty(), "{flag}：{out:?}");
    }
}

#[tokio::test]
async fn listen_tells_the_version_of_the_running_program() {
    let home = Home::new();
    let (_, port, _serving) = start(&home, 0, 600).await;
    let answer = request(port, "GET", "/listen", &format!("127.0.0.1:{port}"), &[]).await;
    assert_eq!(answer.status, 200);
    let body: Value = serde_json::from_slice(&answer.body).expect("是 JSON");
    assert_eq!(body["version"], Value::from(VERSION), "{body}");
}
