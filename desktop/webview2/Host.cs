using System;
using System.Drawing;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace T3Desktop
{
    internal sealed class HostForm : Form
    {
        [DllImport("user32.dll")]
        private static extern uint GetDpiForWindow(IntPtr window);

        [DllImport("user32.dll")]
        private static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);

        [DllImport("user32.dll")]
        private static extern bool AreDpiAwarenessContextsEqual(IntPtr first, IntPtr second);

        protected override bool ShowWithoutActivation { get { return true; } }
        private readonly string url;
        private readonly string profilePath;
        private readonly bool openDevTools;
        private readonly WebView2 browser;
        private readonly string sessionPath;
        private readonly string verificationPath;
        private readonly JavaScriptSerializer serializer = new JavaScriptSerializer();
        private readonly Timer verificationTimer = new Timer();
        private bool closing;
        private bool evaluating;
        private string lastCommand;

        public HostForm(string pageUrl, string userDataFolder, string session, string verification, bool show, bool devTools)
        {
            SuspendLayout();
            url = pageUrl;
            profilePath = userDataFolder;
            openDevTools = devTools;
            sessionPath = session;
            verificationPath = verification;
            // 窗口尺寸以96 DPI为基准，由WinForms随屏幕DPI调整。
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Text = "T3机械臂控制台 · 开发热更新";
            Width = 1060;
            Height = 820;
            MinimumSize = new Size(760, 620);
            StartPosition = FormStartPosition.CenterScreen;
            ShowInTaskbar = true;
            WindowState = show ? FormWindowState.Normal : FormWindowState.Minimized;
            var menu = new MenuStrip();
            var development = new ToolStripMenuItem("开发");
            var refresh = new ToolStripMenuItem("刷新页面", null, (sender, args) => { if (browser.CoreWebView2 != null) browser.Reload(); });
            refresh.ShortcutKeys = Keys.F5;
            var tools = new ToolStripMenuItem("开发工具", null, (sender, args) => { if (browser.CoreWebView2 != null) browser.CoreWebView2.OpenDevToolsWindow(); });
            tools.ShortcutKeys = Keys.F12;
            development.DropDownItems.Add(refresh);
            development.DropDownItems.Add(tools);
            development.DropDownItems.Add("退出", null, (sender, args) => Close());
            menu.Items.Add(development);
            MainMenuStrip = menu;
            browser = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(browser);
            Controls.Add(menu);
            Shown += OnShown;
            FormClosing += OnClosing;
            ResumeLayout(false);
            PerformLayout();
        }

        private async void OnShown(object sender, EventArgs args)
        {
            try
            {
                Directory.CreateDirectory(profilePath);
                var environment = await CoreWebView2Environment.CreateAsync(null, profilePath);
                await browser.EnsureCoreWebView2Async(environment);
                browser.ZoomFactor = 1.0;
                browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
                browser.CoreWebView2.Settings.AreDevToolsEnabled = true;
                browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
                browser.CoreWebView2.NavigationStarting += (source, navigation) =>
                {
                    // 顶层导航保持在当前开发服务，外部链接不自动打开浏览器。
                    if (!String.Equals(new Uri(navigation.Uri).GetLeftPart(UriPartial.Authority), new Uri(url).GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase))
                        navigation.Cancel = true;
                };
                browser.CoreWebView2.NewWindowRequested += (source, request) => { request.Handled = true; };
                browser.CoreWebView2.NavigationCompleted += OnNavigationCompleted;
                browser.Source = new Uri(url);
                if (openDevTools)
                    browser.CoreWebView2.OpenDevToolsWindow();
                if (!String.IsNullOrWhiteSpace(verificationPath))
                {
                    Directory.CreateDirectory(verificationPath);
                    verificationTimer.Interval = 250;
                    verificationTimer.Tick += OnVerification;
                    verificationTimer.Start();
                }
            }
            catch (Exception error)
            {
                MessageBox.Show(this, "桌面页面启动失败：" + error.Message, "T3开发模式", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs args)
        {
            if (!args.IsSuccess)
                Text = "T3机械臂控制台 · 页面加载失败";
            if (!String.IsNullOrWhiteSpace(verificationPath))
                File.WriteAllText(Path.Combine(verificationPath, "navigation.json"), serializer.Serialize(new { success = args.IsSuccess, url = browser.Source.ToString() }), Encoding.UTF8);
        }

        private async void OnVerification(object sender, EventArgs args)
        {
            // 仅显式验收模式启用文件指令，不暴露网络调试端口，不使用键鼠。
            if (evaluating || browser.CoreWebView2 == null) return;
            var path = Path.Combine(verificationPath, "command.json");
            if (!File.Exists(path)) return;
            evaluating = true;
            try
            {
                Dictionary<string, string> command;
                using (var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var reader = new StreamReader(input, Encoding.UTF8))
                    command = serializer.Deserialize<Dictionary<string, string>>(reader.ReadToEnd());
                var id = command["id"];
                if (id == lastCommand) return;
                var action = command["action"];
                var result = "null";
                if (action == "evaluate") result = await browser.ExecuteScriptAsync(command["script"]);
                else if (action == "display")
                {
                    var bounds = Screen.FromHandle(Handle).Bounds;
                    result = serializer.Serialize(new {
                        dpi = GetDpiForWindow(Handle),
                        perMonitorV2 = AreDpiAwarenessContextsEqual(GetWindowDpiAwarenessContext(Handle), new IntPtr(-4)),
                        zoom = browser.ZoomFactor,
                        browserWidth = browser.ClientSize.Width,
                        browserHeight = browser.ClientSize.Height,
                        screenWidth = bounds.Width,
                        screenHeight = bounds.Height
                    });
                }
                else if (action == "capture")
                {
                    using (var image = File.Create(Path.Combine(verificationPath, "window.png")))
                    {
                        var capture = browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, image);
                        if (await Task.WhenAny(capture, Task.Delay(10000)) != capture)
                            throw new TimeoutException("窗口截图超时，请保持验收窗口展开");
                        await capture;
                    }
                }
                else if (action == "reload") browser.Reload();
                else if (action == "close") Close();
                else throw new ArgumentException("未知验收动作");
                File.WriteAllText(Path.Combine(verificationPath, "response.json"), serializer.Serialize(new { id = id, result = result }), Encoding.UTF8);
                lastCommand = id;
            }
            catch (IOException)
            {
                // 验收文件短暂共享冲突时下次重试，不把它当作应用故障。
            }
            catch (Exception error)
            {
                File.WriteAllText(Path.Combine(verificationPath, "error.txt"), error.ToString(), Encoding.UTF8);
            }
            finally { evaluating = false; }
        }

        private async void OnClosing(object sender, FormClosingEventArgs args)
        {
            if (closing) return;
            args.Cancel = true;
            try
            {
                if (!String.IsNullOrEmpty(sessionPath))
                {
                    Dictionary<string, object> session;
                    using (var input = new FileStream(sessionPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    using (var reader = new StreamReader(input, Encoding.UTF8))
                        session = serializer.Deserialize<Dictionary<string, object>>(reader.ReadToEnd());
                    var request = (HttpWebRequest)WebRequest.Create((string)session["url"] + "/__desktop/shutdown");
                    request.Proxy = null;
                    request.Method = "POST";
                    request.ContentLength = 0;
                    request.Headers.Add("x-desktop-token", (string)session["token"]);
                    // 异步请求不会阻塞桌面消息循环；失败时保留控制窗口和后台服务。
                    var pending = request.GetResponseAsync();
                    if (await Task.WhenAny(pending, Task.Delay(5000)) != pending)
                    {
                        request.Abort();
                        throw new TimeoutException("退出检查超时");
                    }
                    using (var response = await pending) { }
                }
                closing = true;
                verificationTimer.Stop();
                Close();
            }
            catch (Exception error)
            {
                if (!String.IsNullOrEmpty(verificationPath))
                    File.WriteAllText(Path.Combine(verificationPath, "close-blocked.txt"), error.ToString(), Encoding.UTF8);
                else
                    MessageBox.Show(this, "暂不能退出，请先完成设备任务并安全失能。" + Environment.NewLine + error.Message, "退出检查", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            var pageUrl = GetArgument(args, "--url") ?? Environment.GetEnvironmentVariable("T3_DEV_URL");
            if (String.IsNullOrWhiteSpace(pageUrl))
            {
                try { Bootstrap(args); }
                catch (Exception error) { MessageBox.Show("无法启动开发服务：" + error.Message, "T3开发模式"); }
                return;
            }
            Uri address;
            if (!Uri.TryCreate(pageUrl, UriKind.Absolute, out address) || address.Scheme != "http" || address.Host != "127.0.0.1")
            {
                MessageBox.Show("桌面开发窗口仅允许本机HTTP服务。", "T3开发模式");
                return;
            }
            var profile = GetArgument(args, "--profile") ?? Path.Combine(Path.GetTempPath(), "t3-webview2-profile");
            var show = HasFlag(args, "--show");
            var devTools = HasFlag(args, "--devtools");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new HostForm(pageUrl, profile, GetArgument(args, "--session"), GetArgument(args, "--verify-directory"), show, devTools));
        }

        private static void Bootstrap(string[] args)
        {
            var configuration = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "launch.json");
            var values = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(File.ReadAllText(configuration, Encoding.UTF8));
            var edition = GetArgument(args, "--edition") ?? values["edition"];
            var arguments = "-m desktop.webview2_dev --show --edition " + Quote(edition);
            foreach (var name in new[] { "--backend-url", "--frontend-port" })
            {
                var value = GetArgument(args, name);
                if (value != null) arguments += " " + name + " " + Quote(value);
            }
            if (HasFlag(args, "--devtools")) arguments += " --devtools";
            var start = new ProcessStartInfo(values["python"], arguments);
            start.WorkingDirectory = values["root"];
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            Process.Start(start);
        }

        private static string Quote(string value)
        {
            if (value.Contains("\"") || value.EndsWith("\\")) throw new ArgumentException("启动参数不合法");
            return "\"" + value + "\"";
        }

        private static bool HasFlag(string[] args, string name)
        {
            foreach (var value in args)
                if (String.Equals(value, name, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        private static string GetArgument(string[] args, string name)
        {
            for (var index = 0; index + 1 < args.Length; index++)
                if (String.Equals(args[index], name, StringComparison.OrdinalIgnoreCase)) return args[index + 1];
            return null;
        }
    }
}
