# uncompyle6 version 3.9.3
# Python bytecode version base 3.7.0 (3394)
# Decompiled from: Python 3.13.13 (tags/v3.13.13:01104ce, Apr  7 2026, 19:25:48) [MSC v.1944 64 bit (AMD64)]
# Embedded file name: subform.py
from PyQt5 import QtCore, QtGui, QtWidgets

class Ui_Form(object):

    def setupUi(self, Form):
        Form.setObjectName("Form")
        Form.resize(941, 535)
        self.gridLayout = QtWidgets.QGridLayout(Form)
        self.gridLayout.setObjectName("gridLayout")
        self.record_button = QtWidgets.QPushButton(Form)
        self.record_button.setObjectName("record_button")
        self.gridLayout.addWidget(self.record_button, 1, 1, 1, 1)
        self.execute_button = QtWidgets.QPushButton(Form)
        self.execute_button.setObjectName("execute_button")
        self.gridLayout.addWidget(self.execute_button, 1, 2, 1, 1)
        self.action_list = QtWidgets.QListWidget(Form)
        self.action_list.setObjectName("action_list")
        self.gridLayout.addWidget(self.action_list, 0, 1, 1, 1)
        self.delete_button = QtWidgets.QPushButton(Form)
        self.delete_button.setObjectName("delete_button")
        self.gridLayout.addWidget(self.delete_button, 2, 1, 1, 1)
        self.checkBox_loop = QtWidgets.QCheckBox(Form)
        self.checkBox_loop.setEnabled(True)
        self.checkBox_loop.setObjectName("checkBox_loop")
        self.gridLayout.addWidget(self.checkBox_loop, 1, 3, 1, 1)
        self.point_table = QtWidgets.QTableWidget(Form)
        self.point_table.setObjectName("point_table")
        self.point_table.setColumnCount(7)
        self.point_table.setRowCount(0)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(0, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(1, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(2, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(3, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(4, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(5, item)
        item = QtWidgets.QTableWidgetItem()
        self.point_table.setHorizontalHeaderItem(6, item)
        self.gridLayout.addWidget(self.point_table, 0, 2, 1, 2)
        self.pushpause = QtWidgets.QPushButton(Form)
        self.pushpause.setEnabled(False)
        self.pushpause.setObjectName("pushpause")
        self.gridLayout.addWidget(self.pushpause, 2, 2, 1, 2)
        self.gridLayout.setColumnStretch(1, 1)
        self.gridLayout.setColumnStretch(2, 2)
        self.retranslateUi(Form)
        QtCore.QMetaObject.connectSlotsByName(Form)

    def retranslateUi(self, Form):
        _translate = QtCore.QCoreApplication.translate
        Form.setWindowTitle(_translate("Form", "Form"))
        self.record_button.setText(_translate("Form", "录制"))
        self.execute_button.setText(_translate("Form", "运行"))
        self.delete_button.setText(_translate("Form", "删除"))
        self.checkBox_loop.setText(_translate("Form", "循环"))
        item = self.point_table.horizontalHeaderItem(0)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "X/J1"))
        item = self.point_table.horizontalHeaderItem(1)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "Y/J2"))
        item = self.point_table.horizontalHeaderItem(2)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "Z/J3"))
        item = self.point_table.horizontalHeaderItem(3)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "RX/J4"))
        item = self.point_table.horizontalHeaderItem(4)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "RY/J5"))
        item = self.point_table.horizontalHeaderItem(5)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "RZ/J6"))
        item = self.point_table.horizontalHeaderItem(6)
        if item is None:
            raise RuntimeError("表格缺少列标题")
        item.setText(_translate("Form", "H"))
        self.pushpause.setText(_translate("Form", "暂停"))
