\getenv app_password APP_PASSWORD
CREATE ROLE opsbunker_app LOGIN PASSWORD :'app_password';
GRANT CONNECT ON DATABASE opsbunker_db TO opsbunker_app;
