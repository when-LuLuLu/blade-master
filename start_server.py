# start_server.py
import http.server
import socketserver
import webbrowser
import os

# 设置服务器端口
PORT = 8000

# 切换到脚本所在目录
os.chdir(os.path.dirname(os.path.abspath(__file__)))

# 启动服务器
Handler = http.server.SimpleHTTPRequestHandler

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"游戏服务器已启动，请在浏览器中打开：http://localhost:{PORT}")
    print("按 Ctrl+C 可停止服务器。")
    # 自动在默认浏览器中打开
    webbrowser.open(f"http://localhost:{PORT}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n服务器已停止。")