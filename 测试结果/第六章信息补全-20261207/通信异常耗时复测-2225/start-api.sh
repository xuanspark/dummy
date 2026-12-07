source /opt/ros/humble/setup.bash
source /opt/t3/live-20261206-1430/teach-studio/ros2_ws/install/setup.bash
export PYTHONPATH=/opt/t3/live-20261207-211609/teach-studio/backend:/opt/t3/live-20261207-211609/teach-studio/ros2_ws/src/robot_core:/opt/t3/live-20261207-211609/teach-studio/ros2_ws/src/robot_nodes:/opt/t3/live-20261207-211609/shared/device:$PYTHONPATH
export ROS_DOMAIN_ID=47 ROS_LOCALHOST_ONLY=1 TEACH_DEVICE=serial TEACH_RUNTIME=ros2 PYTHONUNBUFFERED=1
export TEACH_DB_PATH=/opt/t3/comm-20261207-2225/evidence/teach.db
export TEACH_SERIAL_LOG=/opt/t3/comm-20261207-2225/evidence/serial
cd /opt/t3/live-20261207-211609/teach-studio
exec /opt/t3/live-20261206-1430/teach-studio/.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8018 --workers 1
