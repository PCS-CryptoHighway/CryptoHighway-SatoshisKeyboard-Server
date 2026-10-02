# Kalıp testini kendi yalıtılmış ortamında koştur (değer basılmaz).
# Kullanım (repo kökünden): npx dotenv -e ../Server/.env.test -- bash tests/sk/train/uretec/ortam.sh <komut…>
# DB adı ve Redis ortamdan ezilir; varsayılan TS-2a dilimi (DB …_train2a_test, kalıcılıksız Redis 6423).
export DATABASE_URL="$(SK_TEST_DB="${SK_TEST_DB:-cryptohighway_sk_train2a_test}" node -e 'const u=new URL(process.env.DATABASE_URL);u.pathname="/"+process.env.SK_TEST_DB;console.log(u.toString())')"
export REDIS_URL="${SK_TEST_REDIS:-redis://127.0.0.1:6423/0}"
unset REDIS_HOST REDIS_PORT
exec "$@"
