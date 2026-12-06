-- The current file's path at the top of each editor window. A file inside an installed dependency
-- (a crate, the Rust standard library, a Go module, an npm or Python package) leads with that
-- package's name and version, so a `gd` that leaves the project shows where it landed.
local M = {}

local separator = " › "

local function toolchain_channel(toolchain)
  return toolchain:match("^(.-)%-x86_64%-") or toolchain:match("^(.-)%-aarch64%-") or toolchain
end

-- Each pattern captures what its parser turns into the package name, its version (or nil) and the
-- path inside the package. The first match wins, so the more specific layouts come first.
local packages = {
  -- ~/.cargo/registry/src/<index>/<crate>-<version>/
  {
    "/%.cargo/registry/src/[^/]+/([^/]+)/(.+)$",
    function(dir, rest)
      local name, version = dir:match("^(.-)%-(%d+%.%d+%.%d+.*)$")
      return name or dir, version, rest
    end,
  },
  -- ~/.cargo/git/checkouts/<repository>-<hash>/<revision>/
  { "/%.cargo/git/checkouts/(.-)%-%x+/(%x+)/(.+)$" },
  -- ~/.rustup/toolchains/<channel>-<host>/lib/rustlib/src/rust/library/<crate>/
  {
    "/%.rustup/toolchains/([^/]+)/lib/rustlib/src/rust/library/([^/]+)/(.+)$",
    function(toolchain, crate, rest)
      return crate, toolchain_channel(toolchain), rest
    end,
  },
  -- <GOMODCACHE>/<module>@<version>/, with each capital stored as "!" and its lowercase letter
  {
    "/pkg/mod/(.-)@([^/]+)/(.+)$",
    function(module, version, rest)
      return (module:gsub("!(%l)", string.upper)), version, rest
    end,
  },
  -- the innermost node_modules/@scope/name/ or node_modules/name/
  { ".*/node_modules/(@[^/]+/[^/]+)/(.+)$" },
  { ".*/node_modules/([^/]+)/(.+)$" },
  { ".*/site%-packages/([^/]+)/(.+)$" },
}

---@return {package?: string, version?: string, parts: string[]}
local function locate(path, root)
  for _, layout in ipairs(packages) do
    local captures = { path:match(layout[1]) }
    if captures[1] then
      local name, version, rest
      if layout[2] then
        name, version, rest = layout[2](unpack(captures))
      elseif #captures == 3 then
        name, version, rest = unpack(captures)
      else
        name, rest = unpack(captures)
      end
      return { package = name, version = version, parts = vim.split(rest, "/", { plain = true }) }
    end
  end
  local relative = vim.fs.relpath(root, path)
  if relative then
    return { parts = vim.split(relative, "/", { plain = true }) }
  end
  relative = vim.fs.relpath(vim.env.HOME, path)
  if relative then
    local parts = vim.split(relative, "/", { plain = true })
    table.insert(parts, 1, "~")
    return { parts = parts }
  end
  local parts = vim.split(path:sub(2), "/", { plain = true })
  parts[1] = "/" .. parts[1]
  return { parts = parts }
end

-- Keyed by root and path, since a buffer's crumbs only change when either does.
local cache = {}

local function escape(text)
  return (text:gsub("%%", "%%%%"))
end

function M.render()
  -- %{%…%} evaluates with the drawn window as the current one; g:actual_curwin holds the focused
  -- window's id as a string.
  local win = vim.api.nvim_get_current_win()
  local buf = vim.api.nvim_win_get_buf(win)
  local path = vim.api.nvim_buf_get_name(buf)
  local root = LazyVim.root.cwd()
  local key = root .. "\0" .. path
  local crumbs = cache[key] or locate(path, root)
  cache[key] = crumbs

  -- Only the focused window gets colour, so the bars of the others stay quiet.
  local active = win == tonumber(vim.g.actual_curwin)
  local function hl(group, text)
    return (active and "%#" .. group .. "#" or "") .. escape(text)
  end

  local out = { active and " " or "%#WinBarNC# " }
  if crumbs.package then
    out[#out + 1] = hl("WinBarPackage", crumbs.package)
    if crumbs.version then
      out[#out + 1] = hl("WinBarVersion", " " .. crumbs.version)
    end
    out[#out + 1] = hl("WinBarSeparator", separator)
  end
  -- Truncate the directories when the window is too narrow, keeping the package and the file name.
  out[#out + 1] = "%<"
  local parts = crumbs.parts
  for i = 1, #parts - 1 do
    out[#out + 1] = hl("WinBarDirectory", parts[i]) .. hl("WinBarSeparator", separator)
  end
  local name = parts[#parts]
  local icon, icon_hl = require("mini.icons").get("file", name)
  local modified = vim.bo[buf].modified
  out[#out + 1] = hl(icon_hl, icon .. " ") .. hl(modified and "WinBarModified" or "WinBarFile", name)
  if modified then
    out[#out + 1] = hl("WinBarModified", " ●")
  end
  return table.concat(out)
end

local expression = "%{%v:lua.require'config.winbar'.render()%}"

-- Only windows showing a file get a bar: floats, pickers, explorers and other scratch buffers don't.
-- A bar another plugin set (codediff's Ours/Theirs/Result titles) is left alone, and so are
-- codediff's panes, which it keeps bar-free so the two sides line up.
local function update(win)
  if not vim.api.nvim_win_is_valid(win) then
    return
  end
  local current = vim.wo[win].winbar
  if current ~= "" and current ~= expression then
    return
  end
  local buf = vim.api.nvim_win_get_buf(win)
  local show = vim.api.nvim_win_get_config(win).relative == ""
    and vim.bo[buf].buftype == ""
    and vim.api.nvim_buf_get_name(buf) ~= ""
    and not vim.w[win].codediff_restore
  local value = show and expression or ""
  if current ~= value then
    vim.wo[win].winbar = value
  end
end

local function set_highlights()
  -- Comment's colour without its italics, which make a run of directories hard to read.
  local muted = { fg = vim.api.nvim_get_hl(0, { name = "Comment", link = false }).fg, default = true }
  vim.api.nvim_set_hl(0, "WinBarDirectory", muted)
  vim.api.nvim_set_hl(0, "WinBarVersion", muted)
  for group, link in pairs({
    WinBarPackage = "Special",
    WinBarSeparator = "NonText",
    WinBarFile = "Bold",
    WinBarModified = "MatchParen",
  }) do
    vim.api.nvim_set_hl(0, group, { link = link, default = true })
  end
end

function M.setup()
  set_highlights()
  local group = vim.api.nvim_create_augroup("jacob_winbar", { clear = true })
  vim.api.nvim_create_autocmd("ColorScheme", { group = group, callback = set_highlights })
  vim.api.nvim_create_autocmd({ "BufWinEnter", "WinNew" }, {
    group = group,
    callback = function()
      update(vim.api.nvim_get_current_win())
    end,
  })
  -- Plugins often set buftype or a name after the buffer is already in its window.
  vim.api.nvim_create_autocmd({ "FileType", "BufFilePost" }, {
    group = group,
    callback = function(args)
      for _, win in ipairs(vim.fn.win_findbuf(args.buf)) do
        update(win)
      end
    end,
  })
  for _, win in ipairs(vim.api.nvim_list_wins()) do
    update(win)
  end
end

return M
