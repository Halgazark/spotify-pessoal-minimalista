#!/bin/bash
# As versões de versoes.txt, uma depois da outra, na mesma máquina. Nas rodadas pares, na ordem contrária.
set -u
r=$1
mkdir -p saida
nproc
list=$(cat medir/versoes.txt); [ $((r % 2)) = 0 ] && list=$(tac medir/versoes.txt)
for v in $list; do
  n=${v%%=*}; c=${v#*=}
  git worktree add -f /tmp/v-$n $c >/dev/null 2>&1 || { git fetch -q origin $c && git worktree add -f /tmp/v-$n FETCH_HEAD; }
  echo "== $n rodada $r $(git -C /tmp/v-$n rev-parse --short HEAD)"
  timeout 420 node medir/medir.mjs /tmp/v-$n $n saida/$n-$r.json || echo "falhou $n $r"
  [ $r -gt 1 ] && rm -f saida/$n-$r-*.trace.json
done
true
