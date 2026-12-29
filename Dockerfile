FROM node:22-slim AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/app backend/app
COPY --from=frontend /app/dist frontend-dist
ENV INVENTORO_DATABASE_URL=sqlite:////data/inventoro.db
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "mkdir -p /data && exec uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT}"]
