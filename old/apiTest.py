from http.server import BaseHTTPRequestHandler, HTTPServer


class RequestHandler(BaseHTTPRequestHandler):

  def do_GET(self):
    print(f"GET request received at {self.path}")
    print(f"Headers:\n{self.headers}")

    self.send_response(200)
    self.send_header("Content-type", "text/plain")
    self.end_headers()
    self.wfile.write(b"GET request received")

  def do_POST(self):
    content_length = int(self.headers.get("Content-Length", 0))
    post_data = self.rfile.read(content_length)

    print(f"POST request received at {self.path}")
    print(f"Headers:\n{self.headers}")
    print(f"Body:\n{post_data.decode('utf-8', errors='replace')}")

    self.send_response(200)
    self.send_header("Content-type", "text/plain")
    self.end_headers()
    self.wfile.write(b"POST request received")


if __name__ == "__main__":
  server_address = ("192.168.1.172", 8585)
  httpd = HTTPServer(server_address, RequestHandler)
  print("Listening for HTTP requests on port 8585...")
  try:
    httpd.serve_forever()
  except KeyboardInterrupt:
    print("\nShutting down server.")
    httpd.server_close()