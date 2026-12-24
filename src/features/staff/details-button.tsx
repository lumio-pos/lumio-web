import {
  Button,
  type ButtonProps,
} from "../../components/ui/button/button.tsx";
import { useLayer } from "../../components/ui/dialog/layer.tsx";

/** For the actions of the details. While one of them runs the others wait. */
export function DetailsButton(props: ButtonProps) {
  const { isBusy } = useLayer();
  return (
    <Button {...props} size="small" isDisabled={isBusy && !props.isPending} />
  );
}
