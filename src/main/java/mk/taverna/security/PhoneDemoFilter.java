package mk.taverna.security;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.qrcode.QRCodeWriter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.time.Instant;
import java.util.Arrays;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Only the explicitly selected two-device demo enables this extra gate. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@ConditionalOnProperty(name = {"taverna.demo", "taverna.phone"}, havingValue = "true")
public final class PhoneDemoFilter extends OncePerRequestFilter {
  private String invitation;
  private Instant expires = Instant.MIN;
  private volatile String device;
  private volatile String address;

  private synchronized String issue() {
    invitation = Passwords.random(24);
    expires = Instant.now().plusSeconds(180);
    return invitation;
  }

  private synchronized boolean accept(String code, String remote, HttpServletResponse res) {
    if (device != null || invitation == null || !Instant.now().isBefore(expires)
        || !invitation.equals(code)) return false;
    invitation = null;
    address = remote;
    device = Passwords.random(32);
    res.addHeader("Set-Cookie", ResponseCookie.from("taverna_phone", device)
        .httpOnly(true).path("/").sameSite("Strict").build().toString());
    System.out.println("Phone connected: " + remote);
    return true;
  }

  private static String qr(String url) throws IOException {
    try {
      var matrix = new QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, 1, 1);
      int n = matrix.getWidth();
      StringBuilder b = new StringBuilder("<svg width='290' viewBox='0 0 " + n + " " + n
          + "' xmlns='http://www.w3.org/2000/svg' shape-rendering='crispEdges'><path d='");
      for (int y = 0; y < n; y++)
        for (int x = 0; x < n; x++)
          if (matrix.get(x, y)) b.append("M").append(x).append(" ").append(y).append("h1v1h-1z");
      return b.append("'/></svg>").toString();
    } catch (WriterException e) {
      throw new IOException(e);
    }
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    String host = req.getLocalAddr() + ":" + req.getLocalPort();
    if (!host.equals(req.getHeader("Host"))) {
      res.setStatus(403);
      return;
    }
    String path = req.getRequestURI();
    String remote = req.getRemoteAddr();
    boolean local = req.getLocalAddr().equals(remote);
    if (path.equals("/phone") || path.equals("/pair")) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Content-Security-Policy",
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
      res.setContentType("text/html;charset=UTF-8");
      if (path.equals("/phone") && local) {
        String body = device == null
            ? "<p>Scan within 3 minutes on the same trusted Wi-Fi.</p>" + qr("http://" + host + "/pair#" + issue())
                + "<p>Use the temporary login shown in the terminal. Refresh for a new code.</p>"
            : "<p>Phone paired. Restart the demo to change phones.</p>";
        res.getWriter().write("<title>Taverna | Pair phone</title><main style='text-align:center;font:17px system-ui;color:#532609'><h1>Taverna</h1>"
            + body + "<a style='display:inline-block;background:#f5c827;border-radius:12px;padding:14px 24px;color:inherit' href='/'>Open on this PC</a></main>");
      } else if (path.equals("/pair") && req.getMethod().equals("GET")) {
        res.getWriter().write("""
            <meta name="viewport" content="width=device-width,initial-scale=1"><title>Taverna</title>
            <p>Pairing phone...</p><script>
            const code = location.hash.slice(1);
            history.replaceState(null,'','/pair');
            fetch('/pair',{method:'POST',body:code}).then(r=>{
              if(!r.ok) throw Error();
              location.replace('/');
            }).catch(()=>document.querySelector('p').textContent='Pairing failed. Scan a fresh QR code from the PC.');
            </script>
            """);
      } else if (path.equals("/pair") && req.getMethod().equals("POST")
          && ("http://" + host).equals(req.getHeader("Origin")) && req.getContentLengthLong() == 48
          && accept(new String(req.getInputStream().readNBytes(48), java.nio.charset.StandardCharsets.US_ASCII), remote, res)) {
        res.setStatus(204);
      } else res.setStatus(403);
      return;
    }
    if (local || (device != null && remote.equals(address) && req.getCookies() != null
        && Arrays.stream(req.getCookies()).anyMatch(c -> c.getName().equals("taverna_phone")
            && device.equals(c.getValue())))) {
      chain.doFilter(req, res);
    } else res.setStatus(403);
  }
}
