# 普通版前端

普通版前端使用 Vue 3 和 Vite，页面按工作台视图拆分：

- `views/BasicSettings/`：基础设置。
- `views/MotionControl/`：运动控制。
- `views/Teach/`：示教程序和执行记录。
- `components/`：公共组件目录。
- `stores/`：页面状态与后端请求。

开发启动：

```powershell
npm.cmd ci
npm.cmd run dev
```

开发服务器使用 `5177` 端口，接口代理到普通版后端 `8017` 端口。
