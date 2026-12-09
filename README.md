# StyleGAN Vue

StyleGAN Vue is a single-page client for [StyleGAN FastAPI](https://github.com/curegit/stylegan-fastapi).
In the browser you choose a model, generate images, blend styles, and mix styles, then save the workspace as JSON.
A demo is published at <https://stylegan.mermaid.blue/>.

This project is licensed under the MIT License.

## Build

Node.js `>=22.12.0` is required.
The base styles come from the `nagoya` submodule, so clone with submodules.

```sh
git clone --recursive https://github.com/curegit/stylegan-vue.git
cd stylegan-vue
npm install
npm run dev
```

`npm run dev` starts the Vite dev server.
`npm run build` typechecks the project and writes the static site to `dist/`.

To serve the site from a subdirectory, pass Vite's base path.
It is fixed into the built asset URLs.

```sh
npm run build -- --base=/my/public/path/
```

The API base URL is read from `VITE_STYLEGAN_API` when the client is built.
Leave it unset to use `https://stylegan.mermaid.blue/api`.

```sh
VITE_STYLEGAN_API="https://example.com/api" npm run build
```

## Deployment

Publish the contents of `dist/` on a static file host.
The app has no client-side routes, so the host only needs to serve `index.html` and the built assets.

Set `VITE_STYLEGAN_API` before `npm run build` when the page should call an API other than the public demo.
The value is the API origin plus its path prefix, such as `https://example.com/api`, and it is fixed into the built files.
Changing the variable on the web server afterward does not retarget an existing build.

Docker Compose examples that build this client together with the API are in [StyleGAN Web](https://github.com/curegit/stylegan-web).

## Related Repositories

- [StyleGAN FastAPI](https://github.com/curegit/stylegan-fastapi) is the REST API this client calls.
  Its demo is <https://stylegan.mermaid.blue/api/docs>.
- [StyleGAN Web](https://github.com/curegit/stylegan-web) holds sample Docker configurations for the API and this client.
- [Precure StyleGAN ADA (PyTorch)](https://github.com/curegit/precure-stylegan-torch) is the StyleGAN implementation served by the API.
