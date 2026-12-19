"""当前设备接口开放的命令目录，供两版终端提示与补全。"""

from .device import NO_ARGS, QUERIES


PARAMETERS = {
    "&": ("&0,0,90,0,0,0,1:50,10", "六轴、手爪、速度；0:关度、1:开度（0～100）、2夹持，需主控支持八字段"),
    "!START": ("!START", "启动机械臂，自动建立缺失的 J7 开度参考"),
    "!HD_POS": ("!HD_POS 50", "手爪开度 0～100%，启动时自动建立开度参考"),
    "!HD_I": ("!HD_I 0.5", "手爪电流，单位A"),
    "!RGB_MODE": ("!RGB_MODE 1", "灯效模式0～11"),
    "!RGB_CUSTOM": ("!RGB_CUSTOM 100 130 255", "RGB颜色，三个0～255整数"),
    "#CMDMODE": ("#CMDMODE 1", "命令模式1～4"),
    "#SETLIMIT": ("#SETLIMIT 1 SPEED 5", "写入节点1～7的运动限制"),
    "#SETPID": ("#SETPID 1 KP 30", "写入节点1～7的控制参数"),
    "#OFFSET_J": ("#OFFSET_J 1", "写入节点零偏，执行前核对现场"),
    "#REBOOT": ("#REBOOT 1", "重启指定节点，执行前核对现场"),
}


def command_catalog():
    rows = []
    # 笛卡尔位姿查询保留底层协议兼容，但不再暴露给上位机命令目录。
    for name in sorted((NO_ARGS | QUERIES | PARAMETERS.keys()) - {"#GETLPOS"}):
        example, description = PARAMETERS.get(name, (name, "只读设备查询" if name in QUERIES else "设备控制指令，执行前需确认"))
        rows.append({"name": name, "example": example, "description": description,
                     "readonly": name in QUERIES})
    return {"commands": rows}
