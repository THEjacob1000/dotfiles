local Git = require("snacks.explorer.git")
local Watch = require("snacks.explorer.watch")
local states = {}
local max_bytes = 1024 * 1024

local function explorers()
  return Snacks.picker.get({ source = "explorer", tab = false })
end

-- The checkout changes on jj new even in secondary workspaces with no local Git index.
local function watch_checkout(root, state)
  local handle = vim.uv.new_fs_event()
  if not handle then
    return
  end
  local ok = handle:start(root .. "/.jj/working_copy", {}, function(_, file)
    if file == "checkout" then
      state.dirty = true
      Watch.refresh()
    end
  end)
  if ok then
    state.handle = handle
  else
    handle:close()
  end
end

local watch = Watch.watch
function Watch.watch()
  watch()
  local active = {}
  for _, picker in ipairs(explorers()) do
    local root = vim.fs.root(picker:cwd(), ".jj")
    if root then
      active[root] = true
    end
  end
  for root, state in pairs(states) do
    if not active[root] then
      if state.handle then
        state.handle:close()
      end
      states[root] = nil
    end
  end
end

function Git.refresh(path)
  -- jj diff itself writes locks and temporary files under .jj.
  if path:find("/%.jj/") or path:sub(-4) == "/.jj" then
    return
  end
  for root, state in pairs(states) do
    if path == root or vim.startswith(path, root .. "/") then
      state.dirty = true
    end
  end
end

function Git.is_dirty(cwd)
  local root = vim.fs.root(cwd, ".jj")
  return root ~= nil and (not states[root] or states[root].dirty)
end

local function changes(result, chunks, bytes)
  if bytes > max_bytes or result.code ~= 0 or result.signal ~= 0 then
    local reason = bytes > max_bytes and "status output exceeds 1 MiB" or vim.trim(result.stderr or "")
    vim.notify_once(
      "JJ explorer status unavailable: " .. (reason ~= "" and reason or "diff interrupted"),
      vim.log.levels.WARN
    )
    return {}
  end
  local entries = {}
  for status, path in table.concat(chunks):gmatch("([MADRC])([^%z]+)%z") do
    entries[#entries + 1] = { status = " " .. status, file = path }
  end
  return entries
end

local function scan(root, state)
  if states[root] ~= state then
    return
  end
  state.dirty = false
  local chunks, bytes = {}, 0
  local function collect(_, data)
    if data then
      bytes = bytes + #data
      if bytes <= max_bytes then
        chunks[#chunks + 1] = data
      end
    end
  end
  local cmd =
    { "jj", "diff", "-r", "@", "--color=never", "--no-pager", "-T", 'status_char ++ path.absolute() ++ "\\0"' }
  vim.system(
    cmd,
    { cwd = root, timeout = 5000, stdout = collect },
    vim.schedule_wrap(function(result)
      if states[root] ~= state then
        return
      end
      state.pending = false
      if Git._update(root, changes(result, chunks, bytes)) or state.dirty then
        for _, picker in ipairs(explorers()) do
          if not picker.closed and vim.fs.root(picker:cwd(), ".jj") == root then
            picker.list:set_target()
            picker:find()
          end
        end
      end
    end)
  )
end

function Git.update(cwd, opts)
  local root = vim.fs.root(cwd, ".jj")
  if not root then
    return
  end
  local state = states[root]
  if not state then
    state = { dirty = true }
    states[root] = state
    watch_checkout(root, state)
  end
  if not state.pending and (state.dirty or opts.force) then
    state.pending = true
    vim.defer_fn(function()
      scan(root, state)
    end, 250)
  end
end
