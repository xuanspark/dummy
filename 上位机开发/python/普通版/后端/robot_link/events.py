"""状态心跳携带增量收发日志；慢ROS日志服务不阻塞状态推送。"""

import asyncio


class DeviceLogStream:
    def __init__(self):
        self.pending = None
        self.cursor = 0
        self.session = None
        self.status_session = None

    def poll(self, runtime, status):
        token = status.get("log_session_id") or status.get("log_directory")
        result = None
        if self.pending is not None and self.pending.done():
            try:
                requested_token, requested_cursor, batch = self.pending.result()
                if requested_token == token:
                    session = batch.get("session_id")
                    if self.session and session != self.session and requested_cursor:
                        self.cursor = 0
                    else:
                        self.session = session
                        self.cursor = max(self.cursor, batch.get("cursor", 0))
                        result = batch
            except (ConnectionError, TimeoutError, ValueError, RuntimeError):
                # 保持状态心跳；前端在日志推送过期后回退HTTP，并显示该通道的错误。
                pass
            finally:
                self.pending = None
        if token != self.status_session:
            self.status_session = token
            self.session = None
            self.cursor = 0
        if self.pending is None and not status.get("simulation") and (status.get("port_open") or status.get("connected")):
            cursor = self.cursor

            async def read():
                batch = await asyncio.to_thread(runtime.device_operation, "logs", {"after": cursor})
                return token, cursor, batch

            self.pending = asyncio.create_task(read())
        return result

    def close(self):
        if self.pending is not None:
            if self.pending.done() and not self.pending.cancelled():
                # 页面退出时取走已完成任务的异常，避免留下未处理警告。
                self.pending.exception()
            else:
                self.pending.cancel()
            self.pending = None
