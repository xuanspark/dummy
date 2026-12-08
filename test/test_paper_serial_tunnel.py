"""离线验证字节转接与断线停止；不连接实机串口。"""

import importlib.util
from pathlib import Path
import queue
import re
import socket
import threading
import time
import unittest


SPEC = importlib.util.spec_from_file_location(
    "paper_serial_tunnel", Path(__file__).with_name("paper_serial_tunnel.py")
)
if SPEC is None or SPEC.loader is None:
    raise ImportError("无法加载串口转接模块")
TUNNEL = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(TUNNEL)


class MemoryJournal:
    def __init__(self):
        self.rows = []

    def record(self, event, payload=None, **fields):
        self.rows.append({"event": event, "payload": payload, **fields})


class FakeSerial:
    def __init__(self, stop_reply=True):
        self.received = bytearray()
        self.incoming = queue.Queue()
        self.stop_reply = stop_reply
        self.write_count = 0

    @property
    def in_waiting(self):
        return self.incoming.qsize()

    def feed(self, payload):
        for value in payload:
            self.incoming.put(value)

    def read(self, length):
        payload = bytearray()
        for _ in range(length):
            try:
                payload.append(self.incoming.get(timeout=0.01))
            except queue.Empty:
                break
        return bytes(payload)

    def write(self, payload):
        payload = bytes(payload)
        self.received.extend(payload)
        self.write_count += 1
        match = re.fullmatch(rb"T:(\d+) !STOP\n", payload)
        if match and self.stop_reply:
            self.feed(b"R:999 Stop OK STATE:EMERGENCY_STOP\r\n")
            self.feed(b"R:" + match[1] + b" Stop OK STATE:EMERGENCY_STOP\r\n")
        return len(payload)


class NeverStop:
    def exists(self):
        return False


class SerialTunnelTests(unittest.TestCase):
    def start_forward(self, device):
        client, server = socket.socketpair()
        self.addCleanup(client.close)
        self.addCleanup(server.close)
        journal = MemoryJournal()
        errors = []

        def run():
            try:
                TUNNEL.forward_host(server, device, journal, NeverStop())
            except Exception as error:
                errors.append(error)

        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        self.addCleanup(lambda: thread.join(timeout=2))
        return client, journal, thread, errors

    def wait_until(self, predicate):
        deadline = time.monotonic() + 2
        while not predicate() and time.monotonic() < deadline:
            time.sleep(0.005)
        self.assertTrue(predicate())

    def test_fragmented_commands_and_exact_feedback(self):
        device = FakeSerial()
        client, journal, thread, errors = self.start_forward(device)
        payload = b"T:101 #GETJPOS\nT:102 #STATUS\n"
        client.sendall(payload[:8])
        self.wait_until(lambda: len(journal.rows) > 0)
        self.assertEqual(bytes(device.received), b"")
        client.sendall(payload[8:])
        self.wait_until(lambda: bytes(device.received) == payload)
        reply = b"R:101 GetJPos OK 0 0 90 0 0 0\r\nR:102 Status End\r\n"
        device.feed(reply)
        client.settimeout(2)
        received = b""
        while len(received) < len(reply):
            received += client.recv(4096)
        self.assertEqual(received, reply)
        client.shutdown(socket.SHUT_WR)
        thread.join(timeout=2)
        self.assertFalse(thread.is_alive())
        self.assertEqual(errors, [])

    def test_disconnect_does_not_flush_incomplete_command(self):
        device = FakeSerial()
        client, journal, thread, errors = self.start_forward(device)
        client.sendall(b"T:103 &2,0,90,0,0,0,2")
        client.shutdown(socket.SHUT_WR)
        thread.join(timeout=2)
        self.assertFalse(thread.is_alive())
        self.assertEqual(bytes(device.received), b"")
        self.assertEqual(errors, [])
        self.assertTrue(any(row["event"] == "incomplete_command_discarded" for row in journal.rows))

    def test_oversize_command_is_not_written(self):
        device = FakeSerial()
        client, _, thread, errors = self.start_forward(device)
        client.sendall(b"T:104 " + b"X" * 1024 + b"\n")
        thread.join(timeout=2)
        self.assertEqual(bytes(device.received), b"")
        self.assertEqual(len(errors), 1)
        self.assertIsInstance(errors[0], ValueError)

    def test_stop_requires_matching_transaction(self):
        device = FakeSerial()
        journal = MemoryJournal()
        self.assertTrue(TUNNEL.request_stop(device, journal))
        self.assertEqual(device.write_count, 1)
        self.assertTrue(journal.rows[-1]["acknowledged"])

    def test_stop_timeout_is_not_retried(self):
        device = FakeSerial(stop_reply=False)
        journal = MemoryJournal()
        self.assertFalse(TUNNEL.request_stop(device, journal))
        self.assertEqual(device.write_count, 1)
        self.assertFalse(journal.rows[-1]["acknowledged"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
