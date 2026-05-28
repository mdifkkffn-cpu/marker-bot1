# Koristi Node 22
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Kopiraj package fajlove
COPY package*.json ./

# Instaliraj dependencies
RUN npm ci --omit=dev

# Kopiraj sve fajlove
COPY . .

# Expose port
EXPOSE 3000

# Start bota
CMD ["npm", "start"]


