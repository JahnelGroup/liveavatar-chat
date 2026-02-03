FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# Install all dependencies
RUN npm install --omit=dev && \
    cd server && npm install --omit=dev && \
    cd ../client && npm install && \
    cd ..

# Copy everything
COPY . .

# Build the React app for production
# Set a placeholder API URL - in production, the backend serves the frontend
ENV REACT_APP_API_URL=""
RUN cd client && npm run build

# Clean up client dev dependencies to reduce image size
RUN cd client && rm -rf node_modules && npm install --omit=dev || true

# Expose backend port (serves both API and static files)
EXPOSE 5000

# Set production mode
ENV NODE_ENV=production

# Start the server (serves API + static React build)
CMD ["node", "server/index.js"]
