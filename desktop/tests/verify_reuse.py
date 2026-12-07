"""只读验证现有开发服务复用、重复启动和关闭边界；不操作设备。"""

from datetime import datetime
import json
import subprocess
import sys
import time

from desktop.app import parser, run
from desktop.service import ROOT, read_json


def main():
    args = parser().parse_args()
    folder = ROOT / "desktop/artifacts" / f"reuse-{args.edition}-{datetime.now():%Y%m%d-%H%M%S}"
    folder.mkdir(parents=True, exist_ok=False)
    result = {"checks": {}, "errors": []}

    def verify(window, service, output, emit):
        try:
            if not window.events.loaded.wait(45):
                raise TimeoutError("桌面页面加载超时")
            deadline = time.monotonic() + 15
            while time.monotonic() < deadline:
                rendered = window.evaluate_js("!!document.querySelector('.integrated-shell')")
                if rendered:
                    break
                time.sleep(0.2)
            result["checks"]["pageRendered"] = rendered
            result["checks"]["existingFrontendReused"] = service.reused and service.process is None
            duplicate = folder / "duplicate"
            command = (
                "import sys; from pathlib import Path; from desktop.app import parser,run; "
                "args=parser().parse_args(sys.argv[2:]); "
                "raise SystemExit(run(args,hidden=True,output_folder=Path(sys.argv[1])))"
            )
            completed = subprocess.run(
                [sys.executable, "-c", command, str(duplicate), "--edition", args.edition],
                cwd=ROOT, capture_output=True, timeout=20,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
            events = [json.loads(line) for line in (duplicate / "events.jsonl").read_text(encoding="utf-8").splitlines()]
            result["checks"]["duplicateExitsWithoutWindow"] = (
                completed.returncode == 0 and [event["event"] for event in events] == ["already_running"]
            )
            result["frontend"] = service.config.url
            result["backend"] = service.metadata["backend"]
            result["before_close"] = read_json(service.metadata["backend"] + "/api/health")
        except Exception as error:
            result["errors"].append(str(error))
        finally:
            emit("reuse_verification", result=result)
            window.destroy()

    code = run(args, verifier=verify, hidden=True, output_folder=folder)
    if result.get("frontend"):
        try:
            result["checks"]["existingFrontendSurvivesClose"] = bool(read_json(result["frontend"] + "/__t3_desktop")["hmr"])
            result["after_close"] = read_json(result["backend"] + "/api/health")
            result["checks"]["externalBackendSurvivesClose"] = bool(result["after_close"])
        except Exception as error:
            result["errors"].append(str(error))
    result["exit_code"] = code
    result["passed"] = code == 0 and bool(result["checks"]) and all(result["checks"].values()) and not result["errors"]
    (folder / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"folder": str(folder), "passed": result["passed"]}, ensure_ascii=True))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
