declare module "react-window-infinite-loader" {
  export interface InfiniteLoaderProps {
    isItemLoaded: (index: number) => boolean;
    itemCount: number;
    loadMoreItems: (startIndex: number, stopIndex: number) => Promise<void>;
    children: (props: {
      onItemsRendered: (props: {
        visibleStartIndex: number;
        visibleStopIndex: number;
      }) => void;
      ref: (ref: any) => void;
    }) => React.ReactNode;
  }

  export default function InfiniteLoader(
    props: InfiniteLoaderProps
  ): JSX.Element;
}
