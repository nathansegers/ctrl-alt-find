# Banners op Control Alt Find

De drie CTAI-opdrachten en de vijf banners hebben één [campusingang](https://ctrl-alt-find.local.ai-lab.dev/) en een [publieke ingang](https://ctrl-alt-find.ai-lab.dev/). Het stationsadres is op beide hosts `/general/banner/<id>/`. Maak de stickers op de [publieke QR-pagina](https://ctrl-alt-find.ai-lab.dev/general/banner/qr.html) of op de [campusversie](https://ctrl-alt-find.local.ai-lab.dev/general/banner/qr.html), afhankelijk van het netwerk tijdens de activiteit.

Claude beheert de AR-engine en de vijf bannerpagina's. Codex publiceert de geselecteerde versie naar de gedeelde Rancher-namespace. Na een bannerwijziging bouwt en publiceert dit commando de huidige checkout:

```sh
./deploy/rancher-banners.sh
```

Het script gebruikt de private beheerbundel in `~/Dev/ctrl-alt-find-rancher` met de CTAI-bronnen en de bestaande Rancher-context. Met `CTRL_ALT_FIND_RUNTIME` kun je een andere uitgepakte beheerbundel selecteren.
