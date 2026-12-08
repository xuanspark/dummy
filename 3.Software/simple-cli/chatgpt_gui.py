import sys
import serial
from PyQt5.QtWidgets import QApplication, QMainWindow, QVBoxLayout, QWidget
from PyQt5.QtChart import QChart, QChartView, QLineSeries, QValueAxis
from PyQt5.QtCore import Qt, QTimer, QDateTime

class MainWindow(QMainWindow):
    def __init__(self, port=None):
        super().__init__()

        self.setWindowTitle("MPU6050 Data")
        self.setGeometry(100, 100, 800, 600)

        self.central_widget = QWidget(self)
        self.setCentralWidget(self.central_widget)

        self.chart_view = QChartView(self)
        self.central_layout = QVBoxLayout(self.central_widget)
        self.central_layout.addWidget(self.chart_view)

        self.accel_series_x = QLineSeries()
        self.accel_series_x.setName("Accelerometer Data X")
        self.accel_series_y = QLineSeries()
        self.accel_series_y.setName("Accelerometer Data Y")
        self.accel_series_z = QLineSeries()
        self.accel_series_z.setName("Accelerometer Data Z")

        self.chart = QChart()
        self.chart.addSeries(self.accel_series_x)
        self.chart.addSeries(self.accel_series_y)
        self.chart.addSeries(self.accel_series_z)

        self.axis_x = QValueAxis()
        self.axis_y = QValueAxis()
        self.chart.addAxis(self.axis_x, Qt.AlignmentFlag.AlignBottom)
        self.chart.addAxis(self.axis_y, Qt.AlignmentFlag.AlignLeft)
        for series in (self.accel_series_x, self.accel_series_y, self.accel_series_z):
            series.attachAxis(self.axis_x)
            series.attachAxis(self.axis_y)
        self.chart.setTitle("MPU6050 Accelerometer Data")
        legend = self.chart.legend()
        if legend is not None:
            legend.setVisible(True)
            legend.setAlignment(Qt.AlignmentFlag.AlignBottom)
        self.chart_view.setChart(self.chart)

        self.axis_y.setRange(-2, 2)

        self.serial_port = serial.Serial(port, 115200, timeout=1) if port else None
        status_bar = self.statusBar()
        if status_bar is not None:
            status_bar.showMessage("已连接串口" if port else "未连接设备；可使用 --port 指定串口")

        self.timer = QTimer(self)
        self.timer.timeout.connect(self.update_chart)
        self.timer.start(500)  # Update chart every 500 milliseconds

    def update_chart(self):
        if self.serial_port is None:
            return
        self.serial_port.write(b'#GETMPU\n')
        line = self.serial_port.readline().decode('utf-8').strip()
        if line.startswith("ok"):
            data_str = line[3:].split(' ')
            if len(data_str) == 3:
                try:
                    accel_data = [float(val) for val in data_str]
                    timestamp = QDateTime.currentDateTime().toMSecsSinceEpoch()

                    self.accel_series_x.append(timestamp, accel_data[0])
                    self.accel_series_y.append(timestamp, accel_data[1])
                    self.accel_series_z.append(timestamp, accel_data[2])

                    # Clear previous data points to avoid cluttering the chart
                    if self.accel_series_x.count() > 120:
                        self.accel_series_x.removePoints(0, self.accel_series_x.count() - 20)
                        self.accel_series_y.removePoints(0, self.accel_series_y.count() - 20)
                        self.accel_series_z.removePoints(0, self.accel_series_z.count() - 20)

                    self.axis_x.setRange(timestamp - 120000, timestamp)
                except ValueError as e:
                    print(f"Error parsing data: {e}")

    def closeEvent(self, event):
        self.timer.stop()
        if self.serial_port is not None:
            self.serial_port.close()
        super().closeEvent(event)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="加速度数据查看器")
    parser.add_argument("--port", help="显式连接的串口名称")
    args = parser.parse_args()
    app = QApplication(sys.argv)
    window = MainWindow(port=args.port)
    window.show()
    sys.exit(app.exec_())

