# AFTER 6 POS

A self-hosted restaurant operations workspace for AFTER 6 Restaurant: floor, reservations, kitchen, point of sale and receipts. The separate public website is not part of this repository.

## Local source build only

This is a development baseline, not a signed release or a production install. Use a fresh development database and location. Do not put guest, tax, payment or production credentials into a demo. Review `.env.example` and supply unique local development secrets before starting the stack:

```sh
docker compose up --build --pull never
```

On first use, Docker must have the approved PostgreSQL and build base images available locally. The development Compose setup builds the After 6 web/API images from this source. The app opens on the configured host port (1995 by default); do not expose this setup publicly. Native packages are not signed or distributed by AFTER 6. Published installers, demo hosting and automated releases are disabled for this stage.

## License and provenance

After 6 changes build on **OrderRestro by Raktim Ranjit**, pinned to upstream commit [3c55e72c](https://github.com/Raktim94/orderrestro/tree/3c55e72cc5085a60695ede4c1490f0bab9eb81f8). Original Git history and copyright are retained. See [LICENSE](LICENSE), [NOTICE](NOTICE), [upstream documentation](docs/after6/UPSTREAM-README.md), and [modification notes](docs/after6/BASELINE.md). The program is distributed under AGPL-3.0; network users of a modified deployment must be offered the Corresponding Source of that deployment.
