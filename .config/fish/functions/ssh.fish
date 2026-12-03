function ssh --wraps ssh --description 'Plain logins to the PC or the Mac go through mosh; everything else is ssh unchanged'
    # Only these hosts have mosh-server, and mosh runs a remote command without a shell, so ssh keeps
    # anything with a command, other options, no terminal, or a noninteractive fish (`fish -c` under an
    # agent's PTY). `command ssh` skips this.
    if not status is-interactive; or not test -t 0; or not test -t 1
        command ssh $argv
        return
    end
    set -l mosh_hosts jacob-pc-2 jacob-pc-2.tail8060d.ts.net loke-jacob-mbp-m3 loke-jacob-mbp-m3.tail8060d.ts.net
    set -l rest $argv
    while string match -qr -- '^-tt?$' $rest[1]
        set -e rest[1]
    end
    if test (count $rest) -eq 1; and not string match -q -- '-*' $rest[1]; and command -q mosh
        set -l config (command ssh -G $rest[1] 2>/dev/null)
        if contains -- 'user jacob' $config; and contains -- (string replace -rf '^hostname ' '' $config) $mosh_hosts
            mosh $rest[1]
            return
        end
    end
    command ssh $argv
end
