FROM node:22-alpine AS Builder

WORKDIR /frontend

COPY package.json package-lock.json ./

RUN npm ci

COPY vite.config.js  index.html ./

COPY src/ ./src/

RUN npm run build

FROM nginx:stable-alpine AS runtime

COPY --from=Builder /frontend/dist /usr/share/nginx/html

COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

ENTRYPOINT ["nginx", "-g", "daemon off;"]
