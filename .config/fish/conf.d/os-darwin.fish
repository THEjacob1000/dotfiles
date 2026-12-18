# macOS-only setup. Sourced before config.fish.
if test (__fish_uname) != Darwin
    exit
end

# Homebrew (Apple Silicon)
if test -d /opt/homebrew/bin
    fish_add_path /opt/homebrew/bin /opt/homebrew/sbin
end

# Mermaid CLI needs a browser even when Puppeteer hasn't downloaded one.
set -l chrome '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
if not set -q PUPPETEER_EXECUTABLE_PATH; and test -x "$chrome"
    set -gx PUPPETEER_EXECUTABLE_PATH "$chrome"
end

# Docker Desktop and friends install here
fish_add_path /usr/local/bin
