# Data Structures Multi-User VPL Sandbox
# Includes OpenJDK 21 (javac + java) and Node.js in a minimal, hardened image.

FROM eclipse-temurin:21-jdk-alpine

RUN apk add --no-cache nodejs \
 && addgroup -S vpl \
 && adduser -S -G vpl vpl

WORKDIR /app

# Copy application files owned by root (read-only to the unprivileged vpl user)
COPY package.json server.js ./
COPY engine ./engine
COPY public ./public
COPY labs ./labs

# Pre-compile VplTestRunner.java at image build time for fast evaluations on low-CPU cloud containers
RUN mkdir -p /app/engine/classes \
 && javac -J-Xmx192m -encoding UTF-8 -d /app/engine/classes /app/engine/VplTestRunner.java \
 && chown -R root:root /app \
 && chmod -R a+rX /app

# Run as unprivileged user so executed student Java code cannot modify /app
USER vpl

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV MAX_CONCURRENT_JOBS=2

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["node", "server.js"]
