const path = require("path");

// With DELAY set, reading src/b.js takes 200ms longer, simulating uneven I/O timing.
class DelayReadPlugin {
	apply(compiler) {
		const fs = compiler.inputFileSystem;
		const readFile = fs.readFile.bind(fs);
		const delayed = path.resolve(__dirname, "src/b.js");
		fs.readFile = (file, ...args) => {
			if (file === delayed) setTimeout(() => readFile(file, ...args), 200);
			else readFile(file, ...args);
		};
	}
}

module.exports = {
	mode: "production",
        devtool: false,
	// minimize off for readable output; concatenation off so the mangled export names are visible
	optimization: { minimize: false, concatenateModules: false },
	stats: { providedExports: true },
	plugins: process.env.DELAY ? [new DelayReadPlugin()] : []
};
