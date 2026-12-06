import path from 'path';
import { fileURLToPath } from 'url';
import CopyPlugin from 'copy-webpack-plugin';
import CssMinimizerPlugin from 'css-minimizer-webpack-plugin';
import TerserPlugin from 'terser-webpack-plugin';
import { minify } from 'html-minifier-terser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default (env, argv) => ({
  entry: {
    background: './src/background.ts',
    popup: './src/popup.ts',
    content: './src/content.ts',
    options: './src/options.ts',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
  },
  plugins: [
    new CopyPlugin({
      patterns: [
        // Minify HTML files in production
        {
          from: 'public/**/*.html',
          to: '[name][ext]',
          transform:
            argv.mode === 'production'
              ? (content) => {
                  return minify(content.toString(), {
                    collapseWhitespace: true,
                    removeComments: true,
                    removeRedundantAttributes: true,
                    removeScriptTypeAttributes: true,
                    removeStyleLinkTypeAttributes: true,
                    useShortDoctype: true,
                    minifyCSS: true,
                    minifyJS: true,
                  });
                }
              : undefined,
        },
        // Minify CSS files in production
        {
          from: 'public/**/*.css',
          to: '[name][ext]',
          transform:
            argv.mode === 'production'
              ? (content) => {
                  // Remove comments and whitespace
                  return content
                    .toString()
                    .replace(/\/\*[\s\S]*?\*\//g, '') // Remove comments
                    .replace(/\s+/g, ' ') // Collapse whitespace
                    .replace(/\s*([{}:;,])\s*/g, '$1') // Remove space around punctuation
                    .trim();
                }
              : undefined,
        },
        // Copy other files as-is
        {
          from: 'public',
          to: '.',
          globOptions: {
            ignore: ['**/*.html', '**/*.css'],
          },
        },
      ],
    }),
  ],
  // Optimization for production
  optimization:
    argv.mode === 'production'
      ? {
          minimize: true,
          minimizer: [
            // Minify JavaScript
            new TerserPlugin({
              terserOptions: {
                compress: {
                  drop_console: true, // Remove console.log
                  drop_debugger: true, // Remove debugger
                  pure_funcs: ['console.log', 'console.info', 'console.debug'], // Remove specific console calls
                },
                mangle: {
                  safari10: true, // Fix Safari 10 bug
                },
                format: {
                  comments: false, // Remove all comments
                },
              },
              extractComments: false, // Don't extract comments to separate file
            }),
            // Minify CSS (if any inline CSS)
            new CssMinimizerPlugin(),
          ],
        }
      : undefined,
  // Disable source maps in production to avoid map loading errors
  devtool: argv.mode === 'production' ? false : 'source-map',
});
