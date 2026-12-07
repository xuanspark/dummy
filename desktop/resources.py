"""继承已有CPU限额，避免嵌套作业反复缩小可用CPU。"""

import ctypes
from ctypes import wintypes


def cpu_limit():
    class CpuRate(ctypes.Structure):
        _fields_ = [("ControlFlags", wintypes.DWORD), ("CpuRate", wintypes.DWORD)]

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.QueryInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p,
                                               wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]
    kernel.QueryInformationJobObject.restype = wintypes.BOOL
    current = CpuRate()
    if kernel.QueryInformationJobObject(None, 15, ctypes.byref(current), ctypes.sizeof(current), None):
        if current.ControlFlags & 5 == 5 and 0 < current.CpuRate <= 200:
            # 当前进程已继承不高于2%的硬限额，不创建第二层百分比限制。
            return None, None
    from background_guard import cpu_job

    return cpu_job()
