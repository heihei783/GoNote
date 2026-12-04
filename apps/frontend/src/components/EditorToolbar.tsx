const EditorToolbar = () => {
    return (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-border-light bg-gray-50/50 p-2 dark:border-border-dark dark:bg-[#1a1b2e] px-4 md:px-8">
            <div className="flex items-center gap-1 pr-3 border-r border-gray-200 dark:border-gray-700">
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">undo</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">redo</span>
                </button>
            </div>
            <div className="flex items-center gap-1 px-3 border-r border-gray-200 dark:border-gray-700">
                <select className="bg-transparent border-none text-sm font-medium text-gray-700 dark:text-gray-300 focus:ring-0 cursor-pointer">
                    <option>Normal Text</option>
                    <option>Heading 1</option>
                    <option>Heading 2</option>
                    <option>Heading 3</option>
                </select>
            </div>
            <div className="flex items-center gap-1 px-3 border-r border-gray-200 dark:border-gray-700">
                <button className="rounded p-1.5 text-gray-900 bg-gray-200 dark:text-white dark:bg-white/10 font-bold cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">format_bold</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">format_italic</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">format_underlined</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">strikethrough_s</span>
                </button>
            </div>
            <div className="flex items-center gap-1 px-3 border-r border-gray-200 dark:border-gray-700">
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">format_list_bulleted</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">format_list_numbered</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">check_box</span>
                </button>
            </div>
            <div className="flex items-center gap-1 pl-3">
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">link</span>
                </button>
                <button className="rounded p-1.5 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-white/10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]">image</span>
                </button>
            </div>
        </div>
    );
};

export default EditorToolbar;
