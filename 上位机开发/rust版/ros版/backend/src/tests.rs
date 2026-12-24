use super::*;
use axum::body::Bytes;
use axum::http::Request;
use futures_util::StreamExt;
use http_body_util::{BodyExt, Full};
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::{sleep, Duration};

async fn serve(router: Router) -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    addr
}

async fn request(addr: SocketAddr, method: &str, path: &str, body: Value) -> (u16, Value) {
    let stream = TcpStream::connect(addr).await.unwrap();
    let (mut client, conn) = http1::handshake(TokioIo::new(stream)).await.unwrap();
    tokio::spawn(async move {
        let _ = conn.await;
    });
    let req = Request::builder()
        .method(method)
        .uri(path)
        .header("Host", addr.to_string())
        .header("Content-Type", "application/json")
        .body(Full::new(Bytes::from(body.to_string())))
        .unwrap();
    let res = client.send_request(req).await.unwrap();
    let status = res.status().as_u16();
    let raw = res.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&raw).unwrap())
}

fn application(addr: SocketAddr) -> Router {
    app(Arc::new(App {
        store: store::Store::open(Path::new(":memory:")).unwrap(),
        ros: bridge::Bridge::test(addr),
    }), PathBuf::from("data"))
}

#[tokio::test]
async fn revisions_guard_joint_program_edits() {
    let addr = serve(application("127.0.0.1:0".parse().unwrap())).await;
    let mut data = json!({"name":"独立草稿","points":[{"joints_deg":[0,0,90,0,0,0],"speed":9}],"program_speed":4});
    let (code, saved) = request(addr, "POST", "/api/programs", data.clone()).await;
    assert_eq!(code, 201);
    assert_eq!(saved["revision"], 1);
    assert_eq!(saved["points"][0]["speed"], 9.0);
    data["expected_revision"] = json!(1);
    data["points"][0]["joints_deg"][2] = json!(181);
    assert_eq!(
        request(addr, "PUT", "/api/programs/1", data.clone())
            .await
            .0,
        422
    );
    data["points"][0]["joints_deg"][2] = json!(91);
    assert_eq!(
        request(addr, "PUT", "/api/programs/1", data.clone())
            .await
            .0,
        200
    );
    assert_eq!(request(addr, "PUT", "/api/programs/1", data).await.0, 422);
    let rows = request(addr, "GET", "/api/programs", Value::Null).await.1;
    assert_eq!(rows[0]["revision"], 2);
    assert_eq!(rows[0]["point_count"], 1);
    assert_eq!(rows[0]["program_speed"], 4.0);
}

#[tokio::test]
async fn rejected_requests_never_reach_bridge() {
    let addr = serve(application("127.0.0.1:0".parse().unwrap())).await;
    for (path, body) in [
        ("/api/device/command", json!({"command":"!START"})),
        (
            "/api/device/command",
            json!({"command":"!TEACH_DRAG","confirmed":true}),
        ),
        (
            "/api/device/command",
            json!({"command":"#GETPID all\n!START"}),
        ),
        ("/api/teach/mode", json!({"enabled":true,"mode":"DRAG"})),
        ("/api/motion", json!({"joints_deg":[180,0,90,0,0,0]})),
        (
            "/api/device/command",
            json!({"command":"#SETPID 2 KP 5001","confirmed":true}),
        ),
        (
            "/api/device/command",
            json!({"command":"#SETLIMIT 4 1 2 1.21","confirmed":true}),
        ),
        (
            "/api/device/command",
            json!({"command":"#SETLIMIT 2 CURRENT 2.1","confirmed":true}),
        ),
        (
            "/api/device/command",
            json!({"command":"&0,0,90,0,0,0,1:101,5","confirmed":true}),
        ),
    ] {
        assert_eq!(request(addr, "POST", path, body).await.0, 422);
    }
    assert_eq!(
        request(
            addr,
            "PUT",
            "/api/settings",
            json!({"edit_speed_limit":101})
        )
        .await
        .0,
        422
    );
}

#[tokio::test]
async fn websocket_delivers_console_batches_by_session_and_cursor() {
    let bridge=Router::new().route("/ros/v1",post(|Json(req):Json<Value>|async move {
        let response=match req["op"].as_str().unwrap() {
            "status"=>json!({"runtime":"ros2_rust","connected":true,"port_open":true,
                "status_age_ms":25,"ros_status_age_ms":12,"simulation":false,"log_session_id":"s1"}),
            "logs" if req["payload"]["after"]==0=>json!({"entries":[
                {"seq":1,"text":"#STATUS","direction":"tx","transaction_id":17},
                {"seq":2,"text":"Status OK","direction":"rx","transaction_id":17}],
                "session_id":"s1","cursor":2}),
            "logs" if req["payload"]["after"]==2=>json!({"entries":[],"cursor":2,"session_id":"s1"}),
            _=>panic!("不应请求其他游标或下发控制命令"),
        };
        ([("X-T3-ROS","1")],Json(response))
    }));
    let addr = serve(application(serve(bridge).await)).await;
    let (mut ws, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws/status"))
        .await
        .unwrap();
    for expected in [2, 0] {
        let raw = tokio::time::timeout(Duration::from_secs(3), ws.next())
            .await
            .unwrap()
            .unwrap()
            .unwrap()
            .into_text()
            .unwrap();
        let packet: Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(packet["type"], "status");
        assert_eq!(packet["robot"]["connected"], true);
        assert_eq!(packet["task"], Value::Null);
        assert_eq!(
            packet["logs"]["entries"].as_array().unwrap().len(),
            expected
        );
        assert_eq!(packet["logs"]["session_id"], "s1");
    }
}

#[test]
fn accepted_examples_and_limits_match_the_terminal() {
    for row in model::catalog()["commands"].as_array().unwrap() {
        let mut request = model::Command {
            command: row["example"].as_str().unwrap().into(),
            confirmed: row["readonly"] == false,
        };
        request.check().unwrap();
    }
    for cmd in [
        "&0,0,90,0,0,0,10",
        "@100,200,300,0,0,0,10",
        "#SETLIMIT 4 10 15 1.2",
        "#SETPID 1 5000 20 100 30",
        "#GETPID all",
        "#GETLIMIT 7 CURRENT",
    ] {
        model::Command {
            command: cmd.into(),
            confirmed: true,
        }
        .check()
        .unwrap();
    }
    assert!(model::requires_hand("!HD_O"));
    assert!(model::requires_hand("&0,0,90,0,0,0,1:50,10"));
    assert!(!model::requires_hand("&0,0,90,0,0,0,10"));
    assert!(!model::requires_hand("@100,200,300,0,0,0,10"));
    assert!(model::Command {
        command: "@100,200,300,0,0,0,1:50,10".into(),
        confirmed: true,
    }
    .check()
    .is_err());
}

#[tokio::test]
async fn stale_ros_stream_is_offline_even_with_new_serial_sample() {
    let bridge = Router::new().route(
        "/ros/v1",
        post(|| async {
            (
                [("X-T3-ROS", "1")],
                Json(json!({"connected":true,"runtime":"ros2_rust",
            "status_age_ms":1,"ros_status_age_ms":2100})),
            )
        }),
    );
    let addr = serve(application(serve(bridge).await)).await;
    let (_, status) = request(addr, "GET", "/api/status", Value::Null).await;
    assert_eq!(status["bridge_online"], true);
    assert_eq!(status["connected"], false);
}

#[tokio::test]
async fn single_step_and_program_do_not_swap_speeds_and_results() {
    let bridge = Router::new().route(
        "/ros/v1",
        post(|Json(req): Json<Value>| async move {
            let payload = &req["payload"];
            let response = match req["op"].as_str().unwrap() {
                "status" => json!({"connected":true,"enabled":true,"teaching":false,"active":false,
                "requires_review":false,"runtime":"ros2_rust","simulation":true,
                "status_age_ms":1,"ros_status_age_ms":2}),
                "submit" => json!({"task_id":payload["task_id"]}),
                "events" => json!({"active":false,"events":[
                {"seq":16,"task_id":payload["task_id"],"state":"running","point_index":0},
                {"seq":17,"task_id":payload["task_id"],"state":"succeeded","completed_points":1}]}),
                _ => panic!("测试网关收到了意料之外的动作"),
            };
            ([("X-T3-ROS", "1")], Json(response))
        }),
    );
    let addr = serve(application(serve(bridge).await)).await;
    let point = json!({"joints_deg":[0,0,90,0,0,0],"speed":9});
    let body = json!({"name":"速度检查","points":[point],"program_speed":3});
    assert_eq!(request(addr, "POST", "/api/programs", body).await.0, 201);
    for (path, request_body, expected) in [
        ("/api/programs/1/run", json!({}), 3.),
        ("/api/motion", point, 9.),
    ] {
        let (code, task) = request(addr, "POST", path, request_body).await;
        assert_eq!(code, 202);
        let url = format!("/api/tasks/{}", task["task_id"].as_str().unwrap());
        let mut saved = Value::Null;
        for _ in 0..30 {
            saved = request(addr, "GET", &url, Value::Null).await.1;
            if saved["state"] == "succeeded" {
                break;
            }
            sleep(Duration::from_millis(20)).await;
        }
        assert_eq!(saved["state"], "succeeded");
        assert_eq!(saved["events"][1]["state"], "running");
        assert_eq!(saved["snapshot"]["options"]["program_speed"], expected);
    }
    let row = request(addr, "GET", "/api/programs/1", Value::Null).await.1;
    assert_eq!(row["points"][0]["speed"], 9.);
}
