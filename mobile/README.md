# Taverna mobile preview

Open https://alencvetkov.github.io/Taverna/ on a phone. The public preview runs entirely in memory and uses the demo catalog and floor plan. Choose a role and use Log Out to try another role in the same tab. Reloading starts a fresh demonstration. This version demonstrates selected screens only. No login, real payments, employee records or shared database are connected.

To rebuild, use Node 24 from the project root.

```sh
npm ci --prefix mobile
node mobile/build.mjs
```

Publish only the resulting dist/site/index.html on the gh-pages branch. Keep the ZIP and personal files out of that branch.

## Shared session

In the Windows release, Taverna Demo.cmd remains local. Taverna Phone.cmd starts a fresh Spring Boot demo bound to a private network adapter. It displays the pairing page on the PC and allows one phone to join using a QR code. Refreshing the page before pairing replaces the invitation. The invitation expires after three minutes and cannot be reused. Use trusted Wi-Fi and sample data only because this session uses HTTP. The phone also needs the temporary login shown on the PC. No firewall changes are made by the ZIP. If the network blocks the connection, use the independent mobile preview.
