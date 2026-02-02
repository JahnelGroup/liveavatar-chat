FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# Install all dependencies
RUN npm install && \
    cd server && npm install && \
    cd ../client && npm install && \
    cd ..

# Copy everything
COPY . .

# Build the React app
RUN cd client && npm run build

# Expose port 3000 (frontend proxy) and 5000 (backend)
EXPOSE 3000 5000

# Start both server and client
CMD ["npm", "run", "dev"]
