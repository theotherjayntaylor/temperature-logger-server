from enum import Enum

class ResetReason(Enum):
    ESP_RST_UNKNOWN = 0
    ESP_RST_POWERON = 1
    ESP_RST_EXT = 2
    ESP_RST_SW = 3
    ESP_RST_PANIC = 4
    ESP_RST_INT_WDT = 5
    ESP_RST_TASK_WDT = 6
    ESP_RST_WDT = 7
    ESP_RST_DEEPSLEEP = 8
    ESP_RST_BROWNOUT = 9
    ESP_RST_SDIO = 10
    ESP_RST_USB = 11
    ESP_RST_JTAG = 12
    ESP_RST_EFUSE = 13
    ESP_RST_PWR_GLITCH = 14
    ESP_RST_CPU_LOCKUP = 15

def get_reset_from_code(code):
    if code == 1:
        return "Device Powered On"
    if code == 2:
         return "Reset By Hardware Pin"
    if code == 3:
        return "Hardware Reset Switch Used"
    if code == 4:
        return "Software Panic or Exception"
    if code == 5 or code == 6 or code == 7:
        return "Watchdog Timer Reset"
    if code == 8:
        return "Exit From Deep Sleep"
    if code == 9:
        return "Voltage Brownout"
    if code == 10:
        return "Reset via SDIO"
    if code == 11:
        return "Reset via USB"
    if code == 12:
        return "Reset via JTAG"
    if code == 13:
        return "Efuse Caused Reset"
    if code == 14:
        return "Power Glitch"
    if code == 15:
        return "CPU Lockup"
    else:
        return f"Unknown Reason, code is {code}"