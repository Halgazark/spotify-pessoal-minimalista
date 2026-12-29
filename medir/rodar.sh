#!/bin/bash
set -u
mkdir -p saida
nproc; free -m | head -2
for v in $(cat medir/versoes.txt); do
  n=${v%%=*}; c=${v#*=}
  git worktree add -f /tmp/v-$n $c >/dev/null 2>&1 || { git fetch -q origin $c && git worktree add -f /tmp/v-$n FETCH_HEAD; }
done
for r in 1 2 3; do
  for v in $(cat medir/versoes.txt); do
    n=${v%%=*}
    echo "== $n rodada $r"
    timeout 420 node medir/medir.mjs /tmp/v-$n $n saida/$n-$r.json || echo "falhou $n $r"
    [ $r -gt 1 ] && rm -f saida/$n-$r-*.trace.json
  done
done
node medir/tabela.mjs saida
