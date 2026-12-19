#!/usr/bin/env bash
# 测试使用独立 ROS 域及 pytest 临时数据库，不修改正式数据。
set -eo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/environment.sh"
export ROS_DOMAIN_ID="${TEACH_TEST_ROS_DOMAIN_ID:-27}"
export ROS_LOCALHOST_ONLY=1
export PYTEST_DISABLE_PLUGIN_AUTOLOAD=1
export TEACH_DEVICE=simulation

TEACH_EVIDENCE="$TEACH_ROOT/artifacts/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$TEACH_EVIDENCE"
cd "$TEACH_WS"
/usr/bin/python3 -m colcon test --packages-select robot_tests \
  --event-handlers console_direct+ 2>&1 | tee "$TEACH_EVIDENCE/colcon-test.log"
/usr/bin/python3 -m colcon test-result --verbose 2>&1 | tee "$TEACH_EVIDENCE/colcon-result.log"

cd "$TEACH_ROOT"
.venv/bin/python -m pytest "$TEACH_BACKEND/tests" "$TEACH_WS/src/robot_tests/test/test_serial_startup.py" -q \
  --junitxml="$TEACH_EVIDENCE/backend-results.xml" 2>&1 | tee "$TEACH_EVIDENCE/backend-test.log"
printf '测试证据：%s\n' "$TEACH_EVIDENCE"
