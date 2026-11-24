"""复测已修复的采点手爪字段，保留修复前后的独立证据。"""

import argparse
import time
from paper_collect import Experiment


def main(folder):
    exp = Experiment("http://192.168.2.5:8017", folder)
    exp.request("GET", "/api/health")
    program = exp.program("修复后手爪采点", [])
    point = {"joints_deg": [0, 0, 90, 0, 0, 0], "hand_action": "percent", "hand_percent": 37}
    _, result = exp.request("POST", "/api/motion", point)
    exp.wait(result["task_id"])
    exp.idle()
    time.sleep(0.2)
    exp.request("POST", "/api/teach/mode", {"enabled": True})
    _, captured = exp.request("POST", f'/api/programs/{program["id"]}/record', {})
    saved = captured["points"][0]
    exp.row("S04-fixed", "采点修复复测", "保存37%开度", saved,
            saved["hand_action"] == "percent" and saved["hand_percent"] == 37)
    exp.request("POST", "/api/teach/mode", {"enabled": False})
    _, result = exp.request("POST", "/api/motion", point | {"hand_action": "open"})
    exp.wait(result["task_id"])
    exp.idle()
    time.sleep(0.2)
    _, opened = exp.request("GET", "/api/status")
    task = exp.wait(exp.run_program(program))
    exp.idle()
    time.sleep(0.2)
    _, restored = exp.request("GET", "/api/status")
    exp.row("S05-fixed", "采点回放复测", "先100%再回放恢复37%", restored,
            opened["hand_percent"] == 100 and restored["hand_percent"] == 37 and task["state"] == "succeeded",
            before=opened, task=task)
    exp.raw.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True)
    main(parser.parse_args().folder)
