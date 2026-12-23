-- lean.nvim opens the infoview on entering a Lean buffer but never closes it again
local M = {}

---@type table<string, any> window options of the last Lean window to close
local editor_options = {}

---@return integer lean, integer other windows in this tab, ignoring floats and the infoview itself
local function count_windows()
  local lean, other = 0, 0
  for _, win in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    if vim.api.nvim_win_get_config(win).relative == "" then
      local filetype = vim.bo[vim.api.nvim_win_get_buf(win)].filetype
      if filetype == "lean" then
        lean = lean + 1
      elseif filetype ~= "leaninfo" then
        other = other + 1
      end
    end
  end
  return lean, other
end

local function hide()
  -- marks that we hid it, so one closed by hand stays closed
  vim.t.lean_infoview_hidden = true
  require("lean.infoview").close()
end

---@param win integer
local function save_options(win)
  vim.api.nvim_win_call(win, function()
    for name, info in pairs(vim.api.nvim_get_all_options_info()) do
      if info.scope == "win" then
        editor_options[name] = vim.api.nvim_get_option_value(name, { scope = "global" })
      end
    end
  end)
end

local function sync()
  local infoview = require("lean.infoview")
  local current = infoview.get_current_infoview()
  if not current then
    return
  end

  local lean, other = count_windows()
  if lean > 0 then
    if vim.t.lean_infoview_hidden and vim.bo.filetype == "lean" then
      vim.t.lean_infoview_hidden = nil
      infoview.open()
    end
  elseif current.window then
    if other == 0 then
      -- :bdelete took the last editor window; closing the infoview too would quit nvim
      local buffers = vim.fn.getbufinfo({ buflisted = 1 })
      table.sort(buffers, function(a, b)
        return a.lastused > b.lastused
      end)
      vim.cmd("topleft vnew")
      -- the split copies the infoview's options (no line numbers, fixed width, wrap)
      for name, value in pairs(editor_options) do
        vim.api.nvim_set_option_value(name, value, { win = 0 })
      end
      if buffers[1] then
        vim.bo.bufhidden = "wipe"
        vim.api.nvim_win_set_buf(0, buffers[1].bufnr)
      end
    end
    hide()
  end
end

function M.setup()
  local group = vim.api.nvim_create_augroup("jacob_lean_infoview", { clear = true })
  vim.api.nvim_create_autocmd("BufEnter", { group = group, callback = vim.schedule_wrap(sync) })
  vim.api.nvim_create_autocmd("WinClosed", {
    group = group,
    callback = function(args)
      local win = assert(tonumber(args.match))
      local filetype = vim.bo[vim.api.nvim_win_get_buf(win)].filetype
      if filetype == "lean" then
        save_options(win)
      end
      vim.schedule(function()
        -- :%bdelete closes the infoview along with the Lean window, which isn't closing it by hand
        if filetype == "leaninfo" and count_windows() == 0 then
          vim.t.lean_infoview_hidden = true
        end
        sync()
      end)
    end,
  })
  -- hide it first so :q on the last Lean window quits; sync brings it back if :q is refused
  vim.api.nvim_create_autocmd("QuitPre", {
    group = group,
    callback = function()
      local current = require("lean.infoview").get_current_infoview()
      local lean, other = count_windows()
      if current and current.window and vim.bo.filetype == "lean" and lean == 1 and other == 0 then
        hide()
        vim.schedule(sync)
      end
    end,
  })
end

return M
