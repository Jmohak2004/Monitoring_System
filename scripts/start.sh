#!/usr/bin/env bash
set -e
case "$1" in
  backend) (cd backend && npm install && npm start) ;;
  frontend) (cd frontend && npm install && npm run dev) ;;
  all) docker-compose up --build ;;
  *) echo "Usage: $0 {backend|frontend|all}" ;;
esac

