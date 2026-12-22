FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY OpsBunker.API/OpsBunker.API.csproj OpsBunker.API/packages.lock.json OpsBunker.API/
RUN dotnet restore OpsBunker.API/OpsBunker.API.csproj --locked-mode
COPY OpsBunker.API/ OpsBunker.API/
RUN dotnet publish OpsBunker.API/OpsBunker.API.csproj -c Release --no-restore -o /out -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out/ ./
ENV ASPNETCORE_ENVIRONMENT=Production
USER $APP_UID
EXPOSE 10000
ENTRYPOINT ["dotnet", "OpsBunker.API.dll"]
