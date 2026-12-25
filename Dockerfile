FROM node:24-bookworm-slim AS web
WORKDIR /client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY client/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY server/OpsBunker.API/OpsBunker.API.csproj server/OpsBunker.API/packages.lock.json ./
RUN dotnet restore OpsBunker.API.csproj --locked-mode
COPY server/OpsBunker.API/ ./
RUN dotnet publish OpsBunker.API.csproj -c Release --no-restore -o /out -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out/ ./
COPY --from=web /client/dist/ ./wwwroot/
ENV ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_HTTP_PORTS=10000
USER $APP_UID
EXPOSE 10000
ENTRYPOINT ["dotnet", "OpsBunker.API.dll"]
