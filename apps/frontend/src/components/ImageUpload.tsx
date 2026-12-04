const ImageUpload = () => {
    return (
        <div className="flex justify-center rounded-lg border border-dashed border-gray-300 dark:border-gray-700 px-6 py-8 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors cursor-pointer group">
            <div className="text-center">
                <span className="material-symbols-outlined mx-auto text-[48px] text-gray-300 group-hover:text-primary dark:text-gray-600 dark:group-hover:text-primary transition-colors mb-3">cloud_upload</span>
                <div className="mt-2 flex text-sm leading-6 text-gray-600 dark:text-gray-400 justify-center">
                    <label className="relative cursor-pointer rounded-md bg-transparent font-semibold text-primary focus-within:outline-none focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 hover:text-primary/80" htmlFor="file-upload">
                        <span>Upload an image</span>
                        <input className="sr-only" id="file-upload" name="file-upload" type="file" />
                    </label>
                    <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-xs leading-5 text-gray-500 dark:text-gray-500">PNG, JPG, GIF up to 10MB</p>
            </div>
        </div>
    );
};

export default ImageUpload;
