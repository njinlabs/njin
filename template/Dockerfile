# Builds the site into one program, then runs it on an image without Bun or node_modules.
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=build /app/out ./
# The server runs without root, and writes only to these: the SQLite database, uploaded files and
# cached pages. Keep data/ and uploads/ on persistent volumes.
RUN mkdir -p data uploads .cache && chown 1000:1000 data uploads .cache
USER 1000:1000
ENV PORT=3000
EXPOSE 3000
CMD ["./server"]
