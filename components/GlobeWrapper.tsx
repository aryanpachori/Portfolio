"use client";

import dynamic from "next/dynamic";
import { forwardRef, type ComponentPropsWithoutRef } from "react";

const Globe = dynamic(() => import("react-globe.gl"), {
  ssr: false,
    loading: () => (
      <div
        style={{
          width: 460,
          height: 460,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div className="globe-loader" />
      </div>
    ),
});

type GlobeProps = ComponentPropsWithoutRef<typeof Globe>;

const GlobeWrapper = forwardRef<unknown, GlobeProps>(function GlobeWrapper(
  props,
  ref
) {
  return <Globe ref={ref as never} {...props} />;
});

export default GlobeWrapper;
