using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class MysticLeatherLauncher
{
    private static TcpListener listener;
    private static Thread serverThread;
    private static string siteRoot;
    private static string siteUrl;

    [STAThread]
    private static void Main()
    {
        siteRoot = Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory);
        if (!File.Exists(Path.Combine(siteRoot, "index.html")))
        {
            MessageBox.Show("No encontré index.html. Mantén MysticLeather.exe en la carpeta principal del proyecto.",
                "Mystic Leather", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        try
        {
            listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start();
            int port = ((IPEndPoint)listener.LocalEndpoint).Port;
            siteUrl = "http://127.0.0.1:" + port + "/";
            serverThread = new Thread(ServeRequests);
            serverThread.IsBackground = true;
            serverThread.Start();

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            MainWindow window = new MainWindow();
            OpenStore();
            Application.Run(window);
        }
        catch (Exception error)
        {
            MessageBox.Show("No se pudo iniciar Mystic Leather.\r\n" + error.Message,
                "Mystic Leather", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally
        {
            if (listener != null) listener.Stop();
        }
    }

    private static void OpenStore()
    {
        try
        {
            Process.Start(new ProcessStartInfo(siteUrl) { UseShellExecute = true });
        }
        catch (Exception error)
        {
            MessageBox.Show("No se pudo abrir el navegador. Pulsa «Abrir tienda» para intentarlo otra vez.\r\n" + error.Message,
                "Mystic Leather", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private static void ServeRequests()
    {
        while (listener != null)
        {
            try
            {
                TcpClient client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(HandleRequest, client);
            }
            catch (SocketException) { break; }
            catch (ObjectDisposedException) { break; }
        }
    }

    private static void HandleRequest(object state)
    {
        using (TcpClient client = (TcpClient)state)
        {
            try
            {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 10000;
                NetworkStream stream = client.GetStream();
                StreamReader reader = new StreamReader(stream, Encoding.ASCII, false, 1024, true);
                string request = reader.ReadLine();
                string line;
                while (!String.IsNullOrEmpty(line = reader.ReadLine())) { }
                if (String.IsNullOrEmpty(request)) return;

                string[] parts = request.Split(' ');
                bool headOnly = parts.Length > 0 && parts[0] == "HEAD";
                if (parts.Length < 2 || (parts[0] != "GET" && !headOnly))
                {
                    WriteResponse(stream, 405, "Method Not Allowed", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Method not allowed"), false);
                    return;
                }

                string relative = Uri.UnescapeDataString(parts[1].Split('?')[0]).TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                if (relative.Length == 0) relative = "index.html";
                string fullPath = Path.GetFullPath(Path.Combine(siteRoot, relative));
                string rootPrefix = siteRoot.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                if (!fullPath.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase) &&
                    !String.Equals(fullPath, Path.Combine(siteRoot, "index.html"), StringComparison.OrdinalIgnoreCase))
                {
                    WriteResponse(stream, 403, "Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Forbidden"), !headOnly);
                    return;
                }
                if (!File.Exists(fullPath))
                {
                    WriteResponse(stream, 404, "Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not found"), !headOnly);
                    return;
                }

                byte[] content = File.ReadAllBytes(fullPath);
                WriteResponse(stream, 200, "OK", GetContentType(fullPath), content, !headOnly);
            }
            catch { }
        }
    }

    private static void WriteResponse(NetworkStream stream, int status, string reason, string contentType, byte[] content, bool includeBody)
    {
        string header = "HTTP/1.1 " + status + " " + reason + "\r\n" +
            "Content-Type: " + contentType + "\r\n" +
            "Content-Length: " + content.Length + "\r\n" +
            "Cache-Control: no-cache\r\n" +
            "X-Content-Type-Options: nosniff\r\n" +
            "Connection: close\r\n\r\n";
        byte[] headerBytes = Encoding.ASCII.GetBytes(header);
        stream.Write(headerBytes, 0, headerBytes.Length);
        if (includeBody && content.Length > 0) stream.Write(content, 0, content.Length);
    }

    private static string GetContentType(string path)
    {
        switch (Path.GetExtension(path).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".js": case ".mjs": return "application/javascript; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".png": return "image/png";
            case ".jpg": case ".jpeg": return "image/jpeg";
            case ".gif": return "image/gif";
            case ".webp": return "image/webp";
            case ".svg": return "image/svg+xml";
            case ".ico": return "image/x-icon";
            case ".glb": return "model/gltf-binary";
            case ".gltf": return "model/gltf+json";
            case ".bin": return "application/octet-stream";
            case ".wasm": return "application/wasm";
            case ".mp4": return "video/mp4";
            case ".woff": return "font/woff";
            case ".woff2": return "font/woff2";
            case ".ttf": return "font/ttf";
            case ".obj": case ".mtl": return "text/plain; charset=utf-8";
            default: return "application/octet-stream";
        }
    }

    private sealed class MainWindow : Form
    {
        public MainWindow()
        {
            Text = "Mystic Leather";
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = true;
            ClientSize = new Size(380, 160);
            BackColor = Color.FromArgb(48, 35, 29);
            ForeColor = Color.FromArgb(255, 250, 243);

            Label message = new Label();
            message.Text = "La tienda está abierta en tu navegador.";
            message.Font = new Font("Segoe UI", 11F, FontStyle.Bold);
            message.AutoSize = false;
            message.TextAlign = ContentAlignment.MiddleCenter;
            message.SetBounds(18, 22, 344, 34);
            Controls.Add(message);

            Button open = new Button();
            open.Text = "Abrir tienda";
            open.SetBounds(40, 82, 140, 42);
            open.Click += delegate { OpenStore(); };
            Controls.Add(open);

            Button close = new Button();
            close.Text = "Cerrar aplicación";
            close.SetBounds(200, 82, 140, 42);
            close.Click += delegate { Close(); };
            Controls.Add(close);
        }
    }
}
