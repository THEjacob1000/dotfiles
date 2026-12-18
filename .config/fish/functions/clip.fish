function clip --description "Copy files, a command's output, or piped stdin to the clipboard"
    set -l copy xclip -selection clipboard
    if command -q pbcopy
        set copy pbcopy
        test (uname) = Darwin; and set copy __clip_macos
    end
    if test (count $argv) -eq 0
        $copy
        return
    end
    if test -f $argv[1]; and not test -x $argv[1]
        if test (count $argv) -eq 1; and test $copy[1] = xclip
            set -l mime (file --mime-type -b -- $argv[1])
            if string match -q 'image/*' $mime
                $copy -t $mime -i $argv[1]
                return
            end
        end
        cat -- $argv | $copy
    else
        $argv | $copy
    end
    set -l result $pipestatus
    test $result[1] -eq 0; or return $result[1]
    return $result[2]
end

function __clip_macos
    osascript -l JavaScript -e '
        ObjC.import("AppKit")
        ObjC.import("ImageIO")
        ObjC.bindFunction("CGImageSourceGetType", ["id", ["void *"]])
        const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile
        const source = $.CGImageSourceCreateWithData(data, null)
        const type = ObjC.unwrap($.CGImageSourceGetType(source))
        if (["public.png", "public.jpeg", "public.tiff", "public.heic", "com.compuserve.gif", "org.webmproject.webp"].includes(type)) {
            const board = $.NSPasteboard.generalPasteboard
            board.clearContents
            if (!board.setDataForType(data, type)) throw Error("Cannot copy image")
        } else {
            const copy = $.NSTask.alloc.init
            copy.launchPath = "/usr/bin/pbcopy"
            copy.standardInput = $.NSPipe.pipe
            copy.launch
            const input = copy.standardInput.fileHandleForWriting
            input.writeData(data)
            input.closeFile
            copy.waitUntilExit
            if (copy.terminationStatus) throw Error("pbcopy failed")
        }
    '
end
