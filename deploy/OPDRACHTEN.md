# Opdrachten uitrollen (voor wie de Rancher-site beheert)

Na een gemergde PR met een nieuwe opdracht:

1. **Bestanden.** Kopieer `opdrachten/` (zonder `opdrachten/banners/`, dat komt uit
   `general/banner/`) naar `/opdrachten/` in de webroot. Alles is statisch, zonder buildstap.
2. **Loginregels.** `python3 tools/login-routes.py > login-routes.caddy` en importeer dat
   bestand in de Caddyfile (zie hieronder). Elke `…/<id>/beheer/` is admin-only; een
   opdracht met `"login": {"spel": "howest"}` vraagt een Howest-account op `…/spel/`.
3. **Overzicht.** Zet de opleiding in `/opdrachten/` (overlay `opdrachten.html`) op
   `<a href="/opdrachten/<opleiding>/">`.

## Howest-login (Dex)

Een **oauth2-proxy**-sidecar in de Deployment, in auth-only-modus achter Caddy (zelfde
issuer als de andere AI Lab-apps):

```
--provider=oidc --oidc-issuer-url=https://kubeflow.ai-lab.dev/dex --oidc-email-claim=email
--scope="openid profile email" --email-domain=howest.be --email-domain=student.howest.be
--http-address=127.0.0.1:4180 --upstream=static://202 --reverse-proxy=true
--redirect-url=https://<host>/oauth2/callback --skip-provider-button=true --code-challenge-method=S256
--cookie-name=__Host-caf --cookie-secure=true --cookie-httponly=true --cookie-samesite=lax
--cookie-expire=8h --session-cookie-minimal=true --set-xauthrequest=true
```

Secret met `client_id`, `client_secret`, `cookie_secret` en `ADMIN_EMAILS` (komma's). De
adminlijst staat nooit in deze publieke repository. De Dex-client voeg je toe zoals bij de
andere apps; dat is een wijziging aan de gedeelde platformlogin, dus doet de eigenaar het zelf.

In de Caddyfile, binnen de `route` en vóór de algemene `file_server`:

```caddy
import /etc/ctrl-alt-find/login-routes.caddy

handle /oauth2/* {
	reverse_proxy 127.0.0.1:4180
}
handle @caf_admin {
	header Cache-Control "private, no-store"
	forward_auth 127.0.0.1:4180 {
		uri /oauth2/auth
		copy_headers X-Auth-Request-Email
		@login status 401
		handle_response @login {
			redir * /oauth2/start?rd={uri} 302
		}
	}
	@not_admin not expression `{$ADMIN_EMAILS}.split(',').exists(e, e == {http.request.header.X-Auth-Request-Email})`
	respond @not_admin "Alleen voor de spelleiding." 403
	file_server
}
handle @caf_howest {
	header Cache-Control "private, no-store"
	forward_auth 127.0.0.1:4180 {
		uri /oauth2/auth
		@login status 401
		handle_response @login {
			redir * /oauth2/start?rd={uri} 302
		}
	}
	file_server
}
```

## Controle na uitrol

- Beschrijving en spel: 200 zonder login (tenzij `login.spel = howest`: dan 302 naar `/oauth2/start`).
- `…/beheer/` zonder cookie → 302; met een studentaccount → 403; met een admin → 200.
- De printables liggen onder `beheer/` en vallen dus onder dezelfde regel.
